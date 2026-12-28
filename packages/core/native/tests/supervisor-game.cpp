#include <chrono>
#include <fstream>
#include <string>
#include <thread>
#include <filesystem>
#ifdef _WIN32
#define WIN32_LEAN_AND_MEAN
#include <windows.h>
static std::string utf8(const wchar_t* text) {
  const int size = WideCharToMultiByte(CP_UTF8, 0, text, -1, nullptr, 0, nullptr, nullptr);
  std::string result(size, '\0'); WideCharToMultiByte(CP_UTF8, 0, text, -1, result.data(), size, nullptr, nullptr); result.pop_back(); return result;
}
int wmain(int argc, wchar_t** argv) {
  const wchar_t* environment = _wgetenv(L"GAME_LAUNCHER_USER_DATA"); if (!environment) return 90;
  const auto runtime = std::filesystem::path(environment);
  if (argc > 1 && (std::wstring(argv[1]) == L"--child" || std::wstring(argv[1]) == L"--long-child")) { std::this_thread::sleep_for(std::chrono::milliseconds(std::wstring(argv[1]) == L"--long-child" ? 30000 : 800)); std::ofstream(runtime / "child-done.txt") << "done"; return 0; }
  if (argc > 1 && (std::wstring(argv[1]) == L"--spawn-child" || std::wstring(argv[1]) == L"--spawn-hold-child")) {
    std::wstring command = L"\"" + std::wstring(argv[0]) + L"\" " + (std::wstring(argv[1]) == L"--spawn-hold-child" ? L"--long-child" : L"--child");
    STARTUPINFOW startup{}; startup.cb = sizeof(startup); PROCESS_INFORMATION process{};
    if (!CreateProcessW(argv[0], command.data(), nullptr, nullptr, FALSE, 0, nullptr, nullptr, &startup, &process)) return 91;
    CloseHandle(process.hProcess); CloseHandle(process.hThread); std::ofstream(runtime / "parent-exited.txt") << "exiting"; return 17;
  }
  std::ofstream report(runtime / "arguments.txt"); for (int i = 1; i < argc; ++i) report << utf8(argv[i]) << '\n';
  report << "credential=" << (std::getenv("LAUNCHER_TEST_SECRET") ? "leaked" : "absent") << '\n'; report.close();
  if (argc > 1 && (std::wstring(argv[1]) == L"--hold" || std::wstring(argv[1]) == L"--root")) std::this_thread::sleep_for(std::chrono::seconds(30));
  return 17;
}
#else
#include <cstdlib>
#include <unistd.h>
int main(int argc, char** argv) {
  const char* environment = std::getenv("GAME_LAUNCHER_USER_DATA"); if (!environment) return 90;
  const auto runtime = std::filesystem::path(environment);
  if (argc > 1 && (std::string(argv[1]) == "--child" || std::string(argv[1]) == "--long-child")) { setsid(); std::this_thread::sleep_for(std::chrono::milliseconds(std::string(argv[1]) == "--long-child" ? 30000 : 800)); std::ofstream(runtime / "child-done.txt") << "done"; return 0; }
  if (argc > 1 && (std::string(argv[1]) == "--spawn-child" || std::string(argv[1]) == "--spawn-hold-child")) { const pid_t child = fork(); if (child < 0) return 91; if (child == 0) { execl(argv[0], argv[0], std::string(argv[1]) == "--spawn-hold-child" ? "--long-child" : "--child", nullptr); _exit(92); } std::ofstream(runtime / "parent-exited.txt") << "exiting"; return 17; }
  std::ofstream report(runtime / "arguments.txt"); for (int i = 1; i < argc; ++i) report << argv[i] << '\n';
  report << "credential=" << (std::getenv("LAUNCHER_TEST_SECRET") ? "leaked" : "absent") << '\n'; report.close();
  if (argc > 1 && (std::string(argv[1]) == "--hold" || std::string(argv[1]) == "--root")) std::this_thread::sleep_for(std::chrono::seconds(30));
  return 17;
}
#endif
