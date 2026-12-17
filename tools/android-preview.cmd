@echo off
setlocal
cd /d "%~dp0.." || exit /b 1
rem Prefer the SDK installed for this Windows checkout. A normal Android
rem development machine can instead supply JAVA_HOME, ANDROID_HOME and NDK_HOME.
if not exist ".android-local\sdk" goto build
for %%D in ("..") do set "LOCAL_PARENT=%%~fsD"
for %%D in ("%CD%") do set "LOCAL_TOOLS=%LOCAL_PARENT%\%%~nxD\.android-local"
set "ANDROID_HOME=%LOCAL_TOOLS%\sdk"
set "ANDROID_SDK_ROOT=%ANDROID_HOME%"
set "NDK_HOME=%ANDROID_HOME%\ndk\29.0.14206865"
set "ANDROID_NDK_HOME=%NDK_HOME%"
set "ANDROID_USER_HOME=%LOCAL_TOOLS%\android-user"
set "ANDROID_CLI_BIN=%LOCAL_TOOLS%\bin\android-cli.exe"
set "GRADLE_USER_HOME=%LOCAL_TOOLS%\gradle"
set "CARGO_HOME=%LOCAL_TOOLS%\cargo"
set "RUSTUP_HOME=%LOCAL_TOOLS%\rustup"
set "RUSTUP_TOOLCHAIN=stable-x86_64-pc-windows-msvc"
rem On some Windows machines java.exe on PATH is a legacy JRE.
if exist "%JAVA_HOME%\bin\javac.exe" goto jdk
for %%J in (javac.exe) do set "JAVAC=%%~$PATH:J"
if not defined JAVAC (
  echo Set JAVA_HOME to a JDK or put javac.exe on PATH.
  exit /b 1
)
for %%J in ("%JAVAC%") do for %%D in ("%%~dpJ..") do set "JAVA_HOME=%%~fD"
:jdk
set "PATH=%JAVA_HOME%\bin;%ANDROID_HOME%\platform-tools;%ANDROID_HOME%\cmdline-tools\latest\bin;%PATH%"
:build
python tools\android-preview.py
exit /b %errorlevel%
