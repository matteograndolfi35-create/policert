@echo off
cd /d "%~dp0"
echo Avvio rete locale, deploy, backend e frontend di PoliCert...
start "Rete locale" cmd /k "npx hardhat node"
timeout /t 10 /nobreak >nul
call npx hardhat run scripts/deploy.js --network localhost
start "Backend" cmd /k "npm run start:backend"
start "Frontend" cmd /k "cd frontend && npm run dev"
timeout /t 8 /nobreak >nul
start "" http://localhost:5173
echo Fatto. Lascia aperte le tre finestre. Per fermare tutto chiudile.
pause
