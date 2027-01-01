# Read the rendered wordmark and its campaign line with local Windows OCR.
# Save the decoded crops from every available gate next to the OCR log.
param(
  [Parameter(Mandatory=$true)][string]$Folder,
  [Parameter(Mandatory=$true)][string]$Evidence
)
$ErrorActionPreference='Stop'
[Console]::OutputEncoding=[System.Text.UTF8Encoding]::new($false)
Add-Type -AssemblyName System.Runtime.WindowsRuntime
[void][Windows.Storage.StorageFile,Windows.Storage,ContentType=WindowsRuntime]
[void][Windows.Graphics.Imaging.BitmapDecoder,Windows.Foundation,ContentType=WindowsRuntime]
[void][Windows.Media.Ocr.OcrEngine,Windows.Foundation,ContentType=WindowsRuntime]
[void][Windows.Globalization.Language,Windows.Globalization,ContentType=WindowsRuntime]
$method=[System.WindowsRuntimeSystemExtensions].GetMethods()|Where-Object {
  $_.Name -eq 'AsTask' -and $_.IsGenericMethod -and $_.GetParameters().Length -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1'
}|Select-Object -First 1
function Wait-WitlandsOperation($Task,[type]$ResultType) {
  $async=$method.MakeGenericMethod($ResultType).Invoke($null,@($Task))
  $async.GetAwaiter().GetResult()
}
$lang=[Windows.Globalization.Language]::new('en-US')
$engine=[Windows.Media.Ocr.OcrEngine]::TryCreateFromLanguage($lang)
if (-not $engine) { throw 'No local English recognizer is installed.' }
function Read-WitlandsSign([string]$Path) {
  $source=Wait-WitlandsOperation ([Windows.Storage.StorageFile]::GetFileFromPathAsync($Path)) ([Windows.Storage.StorageFile])
  $stream=Wait-WitlandsOperation ($source.OpenReadAsync()) ([Windows.Storage.Streams.IRandomAccessStreamWithContentType])
  try {
    $decoder=Wait-WitlandsOperation ([Windows.Graphics.Imaging.BitmapDecoder]::CreateAsync($stream)) ([Windows.Graphics.Imaging.BitmapDecoder])
    $bitmap=Wait-WitlandsOperation ($decoder.GetSoftwareBitmapAsync()) ([Windows.Graphics.Imaging.SoftwareBitmap])
    try {
      $result=Wait-WitlandsOperation ($engine.RecognizeAsync($bitmap)) ([Windows.Media.Ocr.OcrResult])
      return $result.Text
    } finally { $bitmap.Dispose() }
  } finally { $stream.Dispose() }
}
$files=Get-ChildItem -LiteralPath $Folder -File -Filter 'B??-*.mp4'
if(-not $files){throw 'No films found.'}
$dest=(New-Item -ItemType Directory -Path $Evidence).FullName
$rows=foreach($file in $files){
  if ($file.BaseName -notmatch '^B\d\d-(6|15|30|45|60)-(W|V|S|F)$'){continue}
  $at=[int]$Matches[1]*24-20
  $gate=$Matches[2]
  $label=Join-Path $dest ($file.BaseName+'.png')
  $area=if($gate -eq 'W'){'crop=1300:454:310:192,scale=780:-2:flags=area'}elseif($gate -eq 'S'){'crop=810:406:135:340'}elseif($gate -eq 'F' -and $file.BaseName -notlike 'B01-*'){'crop=810:406:135:642'}elseif($gate -eq 'F'){'crop=810:406:135:474'}else{'crop=810:406:135:760'}
  & ffmpeg -nostdin -v error -n -filter_threads 1 -threads 1 -i $file.FullName -vf "select=eq(n\,$at),$area" -an -frames:v 1 -threads 1 $label
  if ($LASTEXITCODE) {throw "Decode error for $label"}
  $seen=Read-WitlandsSign $label
  $letters=($seen.ToUpperInvariant() -replace '[^A-Z]','')
  [pscustomobject]@{file=$file.Name;frame=$at;text=$seen;letters_match=$letters -eq 'WITLANDSYOURMINDBUILDSWORLDS'}
}
if(-not $rows){throw "No recognized exports."}
$rows|ConvertTo-Json|Set-Content -Encoding utf8 (Join-Path $dest 'ocr.json')
$rows|Format-Table -AutoSize
if($rows|Where-Object {-not $_.letters_match}){throw 'Review glyphs in decoded PNGs.'}
