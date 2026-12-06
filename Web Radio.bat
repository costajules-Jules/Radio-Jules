@echo off
rem Opens web-radio.html (in the same folder as this file) in its own app window.
rem In this window the QUIT button can close the window properly.
set "PAGE=%~dp0web-radio.html"
if not exist "%PAGE%" (
  echo Could not find web-radio.html next to this file.
  pause
  exit /b
)
start "" chrome --app="file:///%PAGE%" 2>nul || start "" msedge --app="file:///%PAGE%"
