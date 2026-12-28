#include <cstdio>
#include <string>
#include <vector>
#include <chrono>
#include <thread>

static int fail() { std::puts("{\"event\":\"error\",\"code\":\"SPAWN_FAILED\"}"); std::fflush(stdout); return 2; }
static void started() { std::puts("{\"event\":\"started\"}"); std::fflush(stdout); }
static int finished(int code) { std::printf("{\"event\":\"finished\",\"exitCode\":%d}\n", code); std::fflush(stdout); return 0; }

#ifdef _WIN32
#define WIN32_LEAN_AND_MEAN
#include <windows.h>
struct Handle {
  HANDLE value = nullptr;
  ~Handle() { if (value && value != INVALID_HANDLE_VALUE) CloseHandle(value); }
};
static std::wstring quote(const std::wstring& value) {
  std::wstring result = L"\""; size_t slashes = 0;
  for (wchar_t c : value) {
    if (c == L'\\') { ++slashes; continue; }
    result.append(c == L'\"' ? slashes * 2 + 1 : slashes, L'\\'); slashes = 0; result += c;
  }
  result.append(slashes * 2, L'\\'); result += L'\"'; return result;
}
static BOOL CALLBACK closeWindow(HWND window, LPARAM context) {
  DWORD pid = 0; GetWindowThreadProcessId(window, &pid);
  Handle process{OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, FALSE, pid)};
  BOOL inJob = FALSE;
  if (process.value && IsProcessInJob(process.value, reinterpret_cast<HANDLE>(context), &inJob) && inJob) PostMessageW(window, WM_CLOSE, 0, 0);
  return TRUE;
}
int wmain(int argc, wchar_t** argv) {
  if (argc < 3) return fail();
  Handle job{CreateJobObjectW(nullptr, nullptr)}; if (!job.value) return fail();
  JOBOBJECT_EXTENDED_LIMIT_INFORMATION limits{}; limits.BasicLimitInformation.LimitFlags = JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE;
  if (!SetInformationJobObject(job.value, JobObjectExtendedLimitInformation, &limits, sizeof(limits))) return fail();
  SECURITY_ATTRIBUTES security{sizeof(security), nullptr, TRUE};
  Handle nullFile{CreateFileW(L"NUL", GENERIC_READ | GENERIC_WRITE, FILE_SHARE_READ | FILE_SHARE_WRITE, &security, OPEN_EXISTING, 0, nullptr)};
  if (nullFile.value == INVALID_HANDLE_VALUE) return fail();
  SIZE_T size = 0; InitializeProcThreadAttributeList(nullptr, 1, 0, &size);
  std::vector<unsigned char> attributes(size);
  auto list = reinterpret_cast<LPPROC_THREAD_ATTRIBUTE_LIST>(attributes.data());
  if (!InitializeProcThreadAttributeList(list, 1, 0, &size)) return fail();
  if (!UpdateProcThreadAttribute(list, 0, PROC_THREAD_ATTRIBUTE_HANDLE_LIST, &nullFile.value, sizeof(HANDLE), nullptr, nullptr)) { DeleteProcThreadAttributeList(list); return fail(); }
  STARTUPINFOEXW startup{}; startup.StartupInfo.cb = sizeof(startup); startup.StartupInfo.dwFlags = STARTF_USESTDHANDLES;
  startup.StartupInfo.hStdInput = startup.StartupInfo.hStdOutput = startup.StartupInfo.hStdError = nullFile.value; startup.lpAttributeList = list;
  std::wstring command = quote(argv[1]); for (int i = 3; i < argc; ++i) { command += L' '; command += quote(argv[i]); }
  PROCESS_INFORMATION process{};
  const BOOL created = CreateProcessW(argv[1], command.data(), nullptr, nullptr, TRUE, CREATE_SUSPENDED | CREATE_NEW_PROCESS_GROUP | EXTENDED_STARTUPINFO_PRESENT, nullptr, argv[2], &startup.StartupInfo, &process);
  DeleteProcThreadAttributeList(list); if (!created) return fail();
  Handle child{process.hProcess}, thread{process.hThread};
  if (!AssignProcessToJobObject(job.value, child.value)) { TerminateProcess(child.value, 2); return fail(); }
  if (ResumeThread(thread.value) == static_cast<DWORD>(-1)) return fail();
  started(); bool stopping = false; auto stopAt = std::chrono::steady_clock::now();
  for (;;) {
    DWORD available = 0;
    const BOOL connected = PeekNamedPipe(GetStdHandle(STD_INPUT_HANDLE), nullptr, 0, nullptr, &available, nullptr);
    if (!stopping && (!connected || available)) {
      char commandByte = 0; DWORD read = 0;
      if (!connected || !ReadFile(GetStdHandle(STD_INPUT_HANDLE), &commandByte, 1, &read, nullptr) || commandByte == 'S') {
        stopping = true; stopAt = std::chrono::steady_clock::now(); EnumWindows(closeWindow, reinterpret_cast<LPARAM>(job.value));
      }
    }
    if (stopping && std::chrono::steady_clock::now() - stopAt > std::chrono::seconds(2)) TerminateJobObject(job.value, 1);
    JOBOBJECT_BASIC_ACCOUNTING_INFORMATION accounting{};
    if (!QueryInformationJobObject(job.value, JobObjectBasicAccountingInformation, &accounting, sizeof(accounting), nullptr)) return fail();
    if (accounting.ActiveProcesses == 0) { DWORD exitCode = 1; GetExitCodeProcess(child.value, &exitCode); return finished(static_cast<int>(exitCode)); }
    std::this_thread::sleep_for(std::chrono::milliseconds(20));
  }
}
#else
#include <cerrno>
#include <csignal>
#include <cstdlib>
#include <dirent.h>
#include <fcntl.h>
#include <fstream>
#include <sstream>
#include <unordered_map>
#include <poll.h>
#include <sys/prctl.h>
#include <sys/syscall.h>
#include <sys/wait.h>
#include <unistd.h>
// Find even descendants which created a new process group/session.
struct ProcessIdentity { pid_t pid; pid_t parent; std::string started; };
static ProcessIdentity identity(pid_t pid) {
  std::ifstream stat("/proc/" + std::to_string(pid) + "/stat"); std::string line; std::getline(stat, line);
  auto close = line.rfind(')'); if (close == std::string::npos) return {pid, 0, ""};
  std::istringstream fields(line.substr(close + 2)); std::vector<std::string> values; std::string value;
  while (fields >> value) values.push_back(value);
  if (values.size() < 20) return {pid, 0, ""};
  return {pid, static_cast<pid_t>(std::strtol(values[1].c_str(), nullptr, 10)), values[19]};
}
static std::vector<ProcessIdentity> descendants() {
  std::unordered_map<pid_t, ProcessIdentity> parents; DIR* proc = opendir("/proc"); if (!proc) return {};
  while (auto entry = readdir(proc)) {
    char* end = nullptr; long pid = std::strtol(entry->d_name, &end, 10); if (!pid || *end) continue;
    auto process = identity(static_cast<pid_t>(pid)); if (!process.started.empty()) parents[process.pid] = process;
  }
  closedir(proc); std::vector<ProcessIdentity> result;
  for (const auto& item : parents) {
    pid_t current = item.second.parent; size_t remaining = parents.size();
    while (current != getpid() && parents.count(current) && remaining--) current = parents[current].parent;
    if (current == getpid()) result.push_back(item.second);
  }
  return result;
}
int main(int argc, char** argv) {
  if (argc < 3 || prctl(PR_SET_CHILD_SUBREAPER, 1) != 0) return fail();
  const int capability = static_cast<int>(syscall(SYS_pidfd_open, getpid(), 0)); if (capability < 0) return fail(); close(capability);
  int statusPipe[2]; if (pipe2(statusPipe, O_CLOEXEC) != 0) return fail();
  pid_t child = fork();
  if (child < 0) { close(statusPipe[0]); close(statusPipe[1]); return fail(); }
  if (child == 0) {
    close(statusPipe[0]);
    int nullFile = open("/dev/null", O_RDWR);
    if (nullFile >= 0) { dup2(nullFile, STDIN_FILENO); dup2(nullFile, STDOUT_FILENO); dup2(nullFile, STDERR_FILENO); if (nullFile > 2) close(nullFile); }
    if (nullFile < 0 || setsid() < 0 || chdir(argv[2]) < 0) { int error = errno; (void)!write(statusPipe[1], &error, sizeof(error)); _exit(127); }
    std::vector<char*> arguments{argv[1]}; for (int i = 3; i < argc; ++i) arguments.push_back(argv[i]); arguments.push_back(nullptr);
    execv(argv[1], arguments.data()); int error = errno; (void)!write(statusPipe[1], &error, sizeof(error)); _exit(127);
  }
  close(statusPipe[1]); int error = 0; ssize_t count;
  do { count = read(statusPipe[0], &error, sizeof(error)); } while (count < 0 && errno == EINTR);
  close(statusPipe[0]); if (count != 0) { int status; waitpid(child, &status, 0); return fail(); }
  started(); bool stopping = false; auto stopAt = std::chrono::steady_clock::now(); int rootCode = 1;
  for (;;) {
    int status = 0; pid_t exited;
    while ((exited = waitpid(-1, &status, WNOHANG)) > 0) if (exited == child) rootCode = WIFEXITED(status) ? WEXITSTATUS(status) : 128 + WTERMSIG(status);
    if (exited == -1 && errno == ECHILD) return finished(rootCode);
    pollfd input{STDIN_FILENO, POLLIN | POLLHUP, 0};
    if (!stopping && poll(&input, 1, 20) > 0) {
      char command = 0; const ssize_t received = read(STDIN_FILENO, &command, 1);
      if (received <= 0 || command == 'S') { stopping = true; stopAt = std::chrono::steady_clock::now(); }
    }
    if (stopping) {
      const int signal = std::chrono::steady_clock::now() - stopAt > std::chrono::seconds(2) ? SIGKILL : SIGTERM;
      for (const auto& process : descendants()) {
        const int pidfd = static_cast<int>(syscall(SYS_pidfd_open, process.pid, 0));
        if (pidfd < 0) continue;
        if (identity(process.pid).started == process.started) syscall(SYS_pidfd_send_signal, pidfd, signal, nullptr, 0);
        close(pidfd);
      }
      std::this_thread::sleep_for(std::chrono::milliseconds(20));
    }
  }
}
#endif
