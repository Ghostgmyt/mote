param([string]$Out)
Add-Type -AssemblyName System.Speech; $s=New-Object System.Speech.Synthesis.SpeechSynthesizer; $s.SetOutputToWaveFile($Out); $s.Speak('Good morning everyone. The garden meeting starts at nine. Please bring your own gloves.'); $s.Dispose()
