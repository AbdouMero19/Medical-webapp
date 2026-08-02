Add-Type -AssemblyName System.Drawing

$projectRoot = Split-Path -Parent $PSScriptRoot
$outputPath = Join-Path $projectRoot "build\icon.png"
$bitmap = New-Object System.Drawing.Bitmap 256, 256
$graphics = [System.Drawing.Graphics]::FromImage($bitmap)
$graphics.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
$graphics.Clear([System.Drawing.Color]::Transparent)

$background = New-Object System.Drawing.Drawing2D.GraphicsPath
$background.AddArc(0, 0, 116, 116, 180, 90)
$background.AddArc(140, 0, 116, 116, 270, 90)
$background.AddArc(140, 140, 116, 116, 0, 90)
$background.AddArc(0, 140, 116, 116, 90, 90)
$background.CloseFigure()
$brandBrush = New-Object System.Drawing.SolidBrush ([System.Drawing.ColorTranslator]::FromHtml("#176b5b"))
$graphics.FillPath($brandBrush, $background)

$tooth = New-Object System.Drawing.Drawing2D.GraphicsPath
$tooth.StartFigure()
$tooth.AddBezier(77, 65, 91, 51, 107, 57, 128, 57)
$tooth.AddBezier(128, 57, 149, 57, 165, 51, 179, 65)
$tooth.AddBezier(179, 65, 199, 85, 185, 113, 176, 132)
$tooth.AddBezier(176, 132, 166, 154, 160, 192, 146, 198)
$tooth.AddBezier(146, 198, 132, 205, 132, 162, 128, 154)
$tooth.AddBezier(128, 154, 124, 162, 124, 205, 110, 198)
$tooth.AddBezier(110, 198, 96, 192, 90, 154, 80, 132)
$tooth.AddBezier(80, 132, 71, 113, 57, 85, 77, 65)
$tooth.CloseFigure()
$toothBrush = New-Object System.Drawing.SolidBrush ([System.Drawing.ColorTranslator]::FromHtml("#e4f2ed"))
$graphics.FillPath($toothBrush, $tooth)

$highlightPen = [System.Drawing.Pen]::new(
  [System.Drawing.ColorTranslator]::FromHtml("#176b5b"),
  10
)
$highlightPen.StartCap = [System.Drawing.Drawing2D.LineCap]::Round
$highlightPen.EndCap = [System.Drawing.Drawing2D.LineCap]::Round
$highlight = New-Object System.Drawing.Drawing2D.GraphicsPath
$highlight.AddBezier(92, 78, 102, 71, 113, 76, 128, 76)
$highlight.AddBezier(128, 76, 143, 76, 154, 71, 164, 78)
$graphics.DrawPath($highlightPen, $highlight)

$whiteBrush = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::White)
$graphics.FillEllipse($whiteBrush, 156, 54, 40, 40)
$crossPen = [System.Drawing.Pen]::new(
  [System.Drawing.ColorTranslator]::FromHtml("#176b5b"),
  7
)
$crossPen.StartCap = [System.Drawing.Drawing2D.LineCap]::Round
$crossPen.EndCap = [System.Drawing.Drawing2D.LineCap]::Round
$graphics.DrawLine($crossPen, 176, 63, 176, 85)
$graphics.DrawLine($crossPen, 165, 74, 187, 74)

$bitmap.Save($outputPath, [System.Drawing.Imaging.ImageFormat]::Png)

$crossPen.Dispose()
$whiteBrush.Dispose()
$highlight.Dispose()
$highlightPen.Dispose()
$toothBrush.Dispose()
$tooth.Dispose()
$brandBrush.Dispose()
$background.Dispose()
$graphics.Dispose()
$bitmap.Dispose()

Write-Output $outputPath
