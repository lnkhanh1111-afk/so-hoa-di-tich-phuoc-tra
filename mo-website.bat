@echo off
title Cong So Hoa Di Tich Lich Su Xa Phuoc Tra
echo Dang khoi dong may chu noi bo tai http://localhost:8095/ ...
start "" http://localhost:8095/
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0serve.ps1" -Port 8095
