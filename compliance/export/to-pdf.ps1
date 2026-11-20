# Converts every .docx in -InDir to PDF in -OutDir with Microsoft Word (same renderer the recipients use).
# Usage (Windows paths): powershell.exe -ExecutionPolicy Bypass -File to-pdf.ps1 -InDir C:\...\docx -OutDir C:\...\pdf
# Paths are passed to Word as plain [string]: a pipeline value ($_.FullName) made Word hang (2026-11-20).
param([Parameter(Mandatory)][string]$InDir, [Parameter(Mandatory)][string]$OutDir)
$ErrorActionPreference = 'Stop'
New-Item -ItemType Directory -Force -Path $OutDir | Out-Null
foreach ($file in Get-ChildItem -Path $InDir -Filter *.docx | Where-Object { $_.Name -notlike '~$*' }) {
  [string]$src = $file.FullName
  [string]$pdf = Join-Path $OutDir ($file.BaseName + '.pdf')
  $word = New-Object -ComObject Word.Application
  $word.Visible = $false
  $word.DisplayAlerts = 0
  try {
    $doc = $word.Documents.Open($src, $false, $true)
    $doc.ExportAsFixedFormat($pdf, 17) # 17 = wdExportFormatPDF; fonts are embedded
    $doc.Close(0)
    Write-Output $pdf
  } finally {
    $word.Quit()
    [System.Runtime.InteropServices.Marshal]::ReleaseComObject($word) | Out-Null
  }
}
