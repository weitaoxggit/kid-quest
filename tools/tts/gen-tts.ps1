# 用 Windows 内置语音批量生成游戏播报音频（16kHz 单声道 WAV）
# 用法：powershell -NoProfile -ExecutionPolicy Bypass -File tools/tts/gen-tts.ps1
# 输出：$OutDir/<id>.wav

param(
    [string]$Manifest = "$PSScriptRoot\manifest.csv",
    [string]$OutDir   = "$PSScriptRoot\..\..\games\pinyin-td\public\audio\tts",
    [string]$VoiceZh  = "Microsoft Huihui Desktop",
    [string]$VoiceEn  = "Microsoft Zira Desktop"
)

Add-Type -AssemblyName System.Speech
$synth = New-Object System.Speech.Synthesis.SpeechSynthesizer
$fmt = New-Object System.Speech.AudioFormat.SpeechAudioFormatInfo(
    16000,
    [System.Speech.AudioFormat.AudioBitsPerSample]::Sixteen,
    [System.Speech.AudioFormat.AudioChannel]::Mono
)

New-Item -ItemType Directory -Force -Path $OutDir | Out-Null

$rows = Import-Csv -Path $Manifest -Encoding UTF8
$count = 0
foreach ($r in $rows) {
    $voice = if ($r.voice -eq "zira") { $VoiceEn } else { $VoiceZh }
    try {
        $synth.SelectVoice($voice)
    } catch {
        Write-Warning "语音 $voice 不可用，回退中文语音"
        $synth.SelectVoice($VoiceZh)
    }
    $out = Join-Path $OutDir ("{0}.wav" -f $r.id)
    $synth.SetOutputToWaveFile($out, $fmt)
    $synth.Speak($r.text)
    $count++
}
$synth.Dispose()
Write-Host "生成完成：$count 个音频 -> $OutDir"
