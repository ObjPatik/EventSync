@echo off
setlocal enabledelayedexpansion

set "M2_WRAPPER_DIR=%USERPROFILE%\.m2\wrapper\dists\apache-maven-3.9.16"
set "MVN_EXEC="

for /r "%M2_WRAPPER_DIR%" %%F in (mvn.cmd) do (
  if exist "%%F" (
    set "MVN_EXEC=%%F"
    goto :run_mvn
  )
)

where mvn >nul 2>nul
if %ERRORLEVEL% equ 0 (
  set "MVN_EXEC=mvn"
  goto :run_mvn
)

echo [mvnw] Downloading Apache Maven 3.9.16...
powershell -NoProfile -ExecutionPolicy Bypass -Command ^
  "$dir = Join-Path $env:USERPROFILE '.m2\wrapper\dists\apache-maven-3.9.16\dist'; New-Item -ItemType Directory -Force -Path $dir | Out-Null; $zip = Join-Path $dir 'maven.zip'; Invoke-WebRequest -Uri 'https://repo.maven.apache.org/maven2/org/apache/maven/apache-maven/3.9.16/apache-maven-3.9.16-bin.zip' -OutFile $zip; Expand-Archive -Path $zip -DestinationPath $dir -Force; Remove-Item $zip"

for /r "%M2_WRAPPER_DIR%" %%F in (mvn.cmd) do (
  if exist "%%F" (
    set "MVN_EXEC=%%F"
    goto :run_mvn
  )
)

echo [mvnw] ERROR: Could not locate or download Maven 3.9.16.
exit /b 1

:run_mvn
call "%MVN_EXEC%" %*
exit /b %ERRORLEVEL%
