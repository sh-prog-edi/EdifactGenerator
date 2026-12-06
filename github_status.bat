@echo off
rem github_status.bat - Stand der GitHub-Workflows des EdifactGenerators anzeigen.
rem Doppelklick genuegt. Liest nur; startet das PowerShell-Skript ohne die
rem Ausfuehrungsrichtlinie zu aendern (gilt nur fuer diesen einen Aufruf).
chcp 65001 >nul
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0werkzeuge\github_status.ps1" %*
echo.
pause
