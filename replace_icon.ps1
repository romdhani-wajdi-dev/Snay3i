Add-Type -AssemblyName System.Drawing
$img = [System.Drawing.Image]::FromFile('C:\Users\Administrator\Desktop\mylogo.png')
$res = 'c:\Users\Administrator\Desktop\pfa\sna3i\android\app\src\main\res'

$sizes = @{
    'mipmap-mdpi' = 48
    'mipmap-hdpi' = 72
    'mipmap-xhdpi' = 96
    'mipmap-xxhdpi' = 144
    'mipmap-xxxhdpi' = 192
}

foreach ($key in $sizes.Keys) {
    $size = $sizes[$key]
    $bmp = New-Object System.Drawing.Bitmap($img, $size, $size)
    $path = Join-Path $res $key
    $file1 = Join-Path $path 'ic_launcher.png'
    $file2 = Join-Path $path 'ic_launcher_round.png'
    
    # Ignore transparent pixel format issues by simply saving
    $bmp.Save($file1, [System.Drawing.Imaging.ImageFormat]::Png)
    $bmp.Save($file2, [System.Drawing.Imaging.ImageFormat]::Png)
    
    $bmp.Dispose()
    Write-Host "Replaced $key"
}
$img.Dispose()
Write-Host "Done!"
