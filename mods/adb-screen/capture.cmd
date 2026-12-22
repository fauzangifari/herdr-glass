@echo off
rem capture.cmd OUT program args...
rem Runs the program with its output in OUT.part, then moves it over OUT in one step,
rem so the panel never loads a half-written picture. Windows only; other systems use sh.
setlocal
set "OUT=%~1"
for %%F in ("%OUT%") do if not exist "%%~dpF" mkdir "%%~dpF"
set "CMD="
:loop
shift
if "%~1"=="" goto run
set CMD=%CMD% %1
goto loop
:run
%CMD% > "%OUT%.part" 2>nul || exit /b 1
for %%F in ("%OUT%.part") do if %%~zF LSS 100 exit /b 1
move /y "%OUT%.part" "%OUT%" >nul
