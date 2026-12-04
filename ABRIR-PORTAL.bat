@echo off
cd /d "%~dp0"
start "Portal Bigmais - Desenvolvimento" cmd /k node servidor-local.cjs
start "" "http://127.0.0.1:8788/"
