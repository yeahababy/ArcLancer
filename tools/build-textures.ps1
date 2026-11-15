# Shrinks the Universal Base Characters textures (2048 PNG) to game-size JPGs in assets/source/UBC/out,
# which build-heroes.mjs then wraps as base64 modules. Windows only (System.Drawing); the outputs are committed as assets/*.js.
# First extract the textures from the zip:  assets/source/UBC/tex (colour/roughness) and tex/gl (OpenGL normal maps).
#
# usage (from tools/):  powershell -ExecutionPolicy Bypass -File build-textures.ps1
Add-Type -AssemblyName System.Drawing
$root = Join-Path $PSScriptRoot "..\assets\source\UBC"
$tex = Join-Path $root "tex"; $out = Join-Path $root "out"
New-Item -ItemType Directory -Force $out | Out-Null
$enc = [System.Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() | Where-Object { $_.MimeType -eq "image/jpeg" }

function Shrink($src, $dst, $size, $quality, [switch]$gray) {
  $img = [System.Drawing.Image]::FromFile($src)
  $bmp = New-Object System.Drawing.Bitmap $size, $size, ([System.Drawing.Imaging.PixelFormat]::Format24bppRgb)
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
  $g.DrawImage($img, 0, 0, $size, $size); $g.Dispose(); $img.Dispose()
  $p = New-Object System.Drawing.Imaging.EncoderParameters 1
  $p.Param[0] = New-Object System.Drawing.Imaging.EncoderParameter ([System.Drawing.Imaging.Encoder]::Quality), ([long]$quality)
  $bmp.Save($dst, $enc, $p); $bmp.Dispose()
  "{0,-22} {1,5} KB" -f (Split-Path $dst -Leaf), [math]::Round((Get-Item $dst).Length / 1KB)
}

# colour stays at full size: the face (lips, lids, blush) is a small corner of the sheet and the editor camera gets close
Shrink "$tex\T_Superhero_Female_Light_BaseColor.png" "$out\body_f_col.jpg" 2048 86
Shrink "$tex\T_Superhero_Male_Ligh.png"              "$out\body_m_col.jpg" 2048 86
Shrink "$tex\gl\T_Superhero_Female_Normal.png"       "$out\body_f_nrm.jpg" 1024 90
Shrink "$tex\gl\T_Superhero_Male_Normal.png"         "$out\body_m_nrm.jpg" 1024 90
Shrink "$tex\T_Superhero_Female_Roughness.png"       "$out\body_f_rgh.jpg" 512 85
Shrink "$tex\T_Superhero_Male_Roughness.png"         "$out\body_m_rgh.jpg" 512 85
Shrink "$tex\T_Hair_1_BaseColor.png"                 "$out\hair_1_col.jpg" 512 85
Shrink "$tex\T_Hair_2_BaseColor.png"                 "$out\hair_2_col.jpg" 512 85
Shrink "$tex\gl\T_Hair_1_Normal.png"                 "$out\hair_1_nrm.jpg" 1024 88
Shrink "$tex\gl\T_Hair_2_Normal.png"                 "$out\hair_2_nrm.jpg" 1024 88
Shrink "$tex\gl\T_Eye_Normal.png"                    "$out\eye_nrm.jpg" 256 90
