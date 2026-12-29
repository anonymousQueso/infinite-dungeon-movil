# Copia el juego original a web\index.html, le agrega el Alquimista y le engancha la capa movil.
# Ejecutalo cada vez que cambies el juego. El original no se modifica nunca.
param([string]$Origen = (Join-Path (Split-Path (Split-Path $PSScriptRoot)) 'index.html'))
$ErrorActionPreference = 'Stop'
$utf8 = New-Object System.Text.UTF8Encoding($false)
$destino = Join-Path (Split-Path $PSScriptRoot) 'web\index.html'
$h = [IO.File]::ReadAllText([IO.Path]::GetFullPath($Origen), $utf8).Replace("`r`n", "`n")

function Add-Once([string]$texto, [string]$buscar, [string]$poner) {
  $i = $texto.IndexOf($buscar, [StringComparison]::Ordinal)
  if ($i -lt 0 -or $texto.IndexOf($buscar, $i + 1, [StringComparison]::Ordinal) -ge 0) { throw "El juego ha cambiado: no encuentro una sola vez '$buscar'." }
  return $texto.Substring(0, $i) + $poner + $texto.Substring($i + $buscar.Length)
}

# 1. El Alquimista: su bloque y los retoques del motor que necesita.
$bloque = [IO.File]::ReadAllText((Join-Path $PSScriptRoot 'alquimista.js'), $utf8).Replace("`r`n", "`n").TrimEnd()
$lista = [IO.File]::ReadAllText((Join-Path $PSScriptRoot 'retoques.txt'), $utf8).Replace("`r`n", "`n")
$n = 0
foreach ($r in [regex]::Matches($lista, '(?s)<<<<\n(.*?)\n====\n(.*?)\n>>>>')) {
  $h = Add-Once $h $r.Groups[1].Value $r.Groups[2].Value.Replace('{{alquimista.js}}', $bloque); $n++
}

# 2. La capa movil entra justo antes del arranque: las clases ya existen y el juego todavia no ha empezado.
$h = Add-Once $h "</style>`n</head>" "</style>`n<link rel=`"stylesheet`" href=`"movil.css`">`n<link rel=`"icon`" href=`"data:,`">`n</head>"
$h = Add-Once $h 'let game;' "</script>`n<script src=`"movil.js`"></script>`n<script>`n'use strict';`nlet game;"
[IO.File]::WriteAllText($destino, $h, $utf8)
Write-Host "Listo: $destino ($([math]::Round($h.Length / 1KB)) KB, $n retoques)"
