$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent $PSScriptRoot
Push-Location -LiteralPath $projectRoot
try {
    if (-not (Test-Path -LiteralPath '.env')) {
        $localPassword = [guid]::NewGuid().ToString('N')
        @(
            'POSTGRES_USER=trener'
            "POSTGRES_PASSWORD=$localPassword"
            'POSTGRES_DB=trener_dev'
            "DATABASE_URL=postgresql+psycopg://trener:$localPassword@127.0.0.1:55432/trener_dev"
            'APP_ENV=development'
            'ALLOW_SIMULATOR=false'
        ) | Set-Content -LiteralPath '.env' -Encoding utf8
    }
    if (-not (Test-Path -LiteralPath '.venv/Scripts/python.exe')) {
        python -m venv .venv
        if ($LASTEXITCODE -ne 0) { throw 'No se pudo crear el entorno Python' }
    }
    & '.\.venv\Scripts\python.exe' -m pip install -r backend/requirements.txt
    if ($LASTEXITCODE -ne 0) { throw 'Falló la instalación de dependencias Python' }
    docker compose up -d --wait db
    if ($LASTEXITCODE -ne 0) { throw 'Inicia Docker Desktop y vuelve a ejecutar setup.ps1' }
    & '.\.venv\Scripts\alembic.exe' -c backend/alembic.ini upgrade head
    if ($LASTEXITCODE -ne 0) { throw 'Fallaron las migraciones' }
    Push-Location -LiteralPath frontend
    try { npm.cmd ci } finally { Pop-Location }
    if ($LASTEXITCODE -ne 0) { throw 'Falló la instalación del frontend' }
    Write-Host 'Preparación completa. Consulta README.md para iniciar API, worker y panel.'
} finally { Pop-Location }
