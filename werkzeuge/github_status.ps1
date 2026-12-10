# github_status.ps1 — Blick auf das GitHub-Repository: Stand der überwachten Workflows.
#
# Aufruf über github_status.bat (Doppelklick) oder:
#   powershell -NoProfile -ExecutionPolicy Bypass -File werkzeuge\github_status.ps1
#
# Liest nur (öffentliche GitHub-API, ohne Anmeldung, 60 Abfragen je Stunde).
# Optional: Umgebungsvariable GITHUB_TOKEN (lesend) für ein höheres Abfragekontingent.
# Läuft mit Windows PowerShell 5.1 und PowerShell 7.

param(
  [string]$Repo = "sh-prog-edi/EdifactGenerator",
  [int]$Laeufe = 5
)

$ErrorActionPreference = "Stop"
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
try { [Console]::OutputEncoding = [Text.Encoding]::UTF8 } catch { }

# Überwachte Workflows: Datei, Anzeigename, nach wie vielen Stunden ohne Lauf gewarnt wird
$Workflows = @(
  @{ Datei = "format-wache.yml"; Name = "Formatwache (BDEW-Dokumente)"; MaxStunden = 26 },
  @{ Datei = "ci.yml";           Name = "CI (Regression)";             MaxStunden = 24 * 8 },
  @{ Datei = "release.yml";      Name = "Release";                     MaxStunden = 0 }
)
# Termine, die nicht verpasst werden dürfen
$Termine = @(
  @{ Datum = [datetime]"2027-01-04"; Text = "Token für den Formatwache-Auslöser (cron-job.org) läuft ab — vorher erneuern" },
  @{ Datum = [datetime]"2028-03-10"; Text = "GitHub-API-Version 2022-11-28 entfällt — Header bei cron-job.org umstellen" }
)

$Kopf = @{ "Accept" = "application/vnd.github+json"; "X-GitHub-Api-Version" = "2022-11-28";
           "User-Agent" = "EdifactGenerator-Status" }
if ($env:GITHUB_TOKEN) { $Kopf["Authorization"] = "Bearer $($env:GITHUB_TOKEN)" }

$script:OhneToken = $false
# Texte aus der GitHub-API ohne Steuerzeichen ausgeben (ANSI-/VT-Sequenzen in
# PR-Titeln würden sonst im Terminal wirken — Sicherheitsaudit SEC-05).
function Sauber([object]$Text) {
  return ([string]$Text) -replace '[\x00-\x1F\x7F\x9B]', ''
}

function Api([string]$Pfad) {
  # Ohne Pfad die Repository-Adresse selbst — ein Schrägstrich am Ende ergäbe 404.
  $url = "https://api.github.com/repos/$Repo"
  if ($Pfad) { $url = "$url/$Pfad" }
  try {
    return Invoke-RestMethod -Uri $url -Headers $Kopf -TimeoutSec 30 -UseBasicParsing
  } catch {
    $code = 0
    if ($_.Exception.Response) { $code = [int]$_.Exception.Response.StatusCode }
    # Ein gesetztes GITHUB_TOKEN ohne Zugriff auf dieses Repository liefert 401/403/404 —
    # dann ohne Anmeldung wiederholen (das Repository ist öffentlich).
    if ($Kopf.ContainsKey("Authorization") -and ($code -eq 401 -or $code -eq 403 -or $code -eq 404)) {
      $Kopf.Remove("Authorization")
      $script:OhneToken = $true
      return Invoke-RestMethod -Uri $url -Headers $Kopf -TimeoutSec 30 -UseBasicParsing
    }
    throw "$url -> $($_.Exception.Message)"
  }
}
# GitHub liefert Zeitpunkte als ISO-Text in UTC. PowerShell 7 wandelt sie beim
# JSON-Lesen schon in DateTime um, Windows PowerShell 5.1 nicht — beides abdecken.
function ZuUtc($iso) {
  if ($iso -is [datetime]) { return $iso.ToUniversalTime() }
  [datetime]::Parse([string]$iso, [Globalization.CultureInfo]::InvariantCulture,
    ([Globalization.DateTimeStyles]::AdjustToUniversal -bor [Globalization.DateTimeStyles]::AssumeUniversal))
}
function Zeit($iso) {
  if (-not $iso) { return "—" }
  (ZuUtc $iso).ToLocalTime().ToString("dd.MM.yyyy HH:mm")
}
function Alter($iso) {
  if (-not $iso) { return [double]::MaxValue }
  ((Get-Date).ToUniversalTime() - (ZuUtc $iso)).TotalHours
}
function Ergebnis($lauf) {
  if ($lauf.status -ne "completed") { return @{ Text = "läuft ($($lauf.status))"; Farbe = "Cyan" } }
  switch ($lauf.conclusion) {
    "success"   { return @{ Text = "erfolgreich";  Farbe = "Green" } }
    "failure"   { return @{ Text = "FEHLGESCHLAGEN"; Farbe = "Red" } }
    "cancelled" { return @{ Text = "abgebrochen";  Farbe = "Yellow" } }
    "skipped"   { return @{ Text = "übersprungen"; Farbe = "DarkGray" } }
    default     { return @{ Text = "$($lauf.conclusion)"; Farbe = "Yellow" } }
  }
}
$Ausloeser = @{ "schedule" = "Zeitplan"; "workflow_dispatch" = "von Hand/cron-job.org";
                "push" = "Push"; "pull_request" = "Pull Request" }

$warnungen = New-Object System.Collections.ArrayList
Write-Host ""
Write-Host "GitHub-Status $Repo — $(Get-Date -Format 'dd.MM.yyyy HH:mm')" -ForegroundColor White
Write-Host ("=" * 78)

try {
  $repoInfo = Api ""
  $main = Api "commits/$($repoInfo.default_branch)"
  Write-Host ("Letzter Commit auf {0}: {1}  {2}  {3}" -f $repoInfo.default_branch,
    $main.sha.Substring(0, 7), (Zeit $main.commit.committer.date),
    (Sauber (($main.commit.message -split "`n")[0])))   # Steuerzeichen filtern (Audit 5, CSEC-07)
} catch {
  Write-Host "GitHub nicht erreichbar: $($_.Exception.Message)" -ForegroundColor Red
  Write-Host "PowerShell $($PSVersionTable.PSVersion) | GITHUB_TOKEN gesetzt: $([bool]$env:GITHUB_TOKEN)" -ForegroundColor DarkGray
  exit 1
}
if ($script:OhneToken) {
  Write-Host "Hinweis: GITHUB_TOKEN hat keinen Zugriff auf $Repo — ohne Anmeldung abgefragt." -ForegroundColor Yellow
}

foreach ($wf in $Workflows) {
  Write-Host ""
  Write-Host $wf.Name -ForegroundColor White -NoNewline
  Write-Host "  ($($wf.Datei))" -ForegroundColor DarkGray
  try {
    $runs = (Api "actions/workflows/$($wf.Datei)/runs?per_page=$Laeufe").workflow_runs
  } catch {
    Write-Host "  nicht abrufbar: $($_.Exception.Message)" -ForegroundColor Yellow
    continue
  }
  if (-not $runs -or $runs.Count -eq 0) {
    Write-Host "  noch kein Lauf" -ForegroundColor DarkGray
    continue
  }
  foreach ($lauf in $runs) {
    $e = Ergebnis $lauf
    $wie = $Ausloeser[$lauf.event]; if (-not $wie) { $wie = $lauf.event }
    Write-Host ("  #{0,-4} {1}  {2,-22} " -f $lauf.run_number, (Zeit $lauf.created_at), $wie) -NoNewline
    Write-Host $e.Text -ForegroundColor $e.Farbe
  }
  $letzter = $runs[0]
  Write-Host "  Letzter Lauf: $(Sauber $letzter.html_url)" -ForegroundColor DarkGray

  # Formatwache: Was hat der letzte abgeschlossene Lauf getan?
  if ($wf.Datei -eq "format-wache.yml") {
    $fertig = $runs | Where-Object { $_.status -eq "completed" } | Select-Object -First 1
    if ($fertig) {
      $jobs = (Api "actions/runs/$($fertig.id)/jobs").jobs
      $neu = @($jobs | Where-Object { $_.name -and $_.name -ne "pruefen" -and $_.conclusion -ne "skipped" })
      if ($fertig.conclusion -eq "success" -and $neu.Count -eq 0) {
        Write-Host "  Ergebnis: keine neuen BDEW-Fassungen (nur Prüfung gelaufen)" -ForegroundColor Green
      } else {
        foreach ($j in $jobs) {
          if (-not $j.name) { continue }
          $f = "Gray"; if ($j.conclusion -eq "failure") { $f = "Red" } elseif ($j.conclusion -eq "success") { $f = "Green" }
          Write-Host ("    Schritt {0,-14} {1}" -f $j.name, $j.conclusion) -ForegroundColor $f
        }
        # Ob wirklich etwas Neues da ist, zeigt erst ein offener Pull Request oder ein
        # Issue (unten): Ein Nulllauf durchläuft „aufbereiten"/„vorschlagen" ebenfalls, ohne etwas
        # anzulegen.
        Write-Host "  (Aktualisierung gelaufen — Ergebnis siehe „Offen“; ohne Eintrag dort war es ein Nulllauf ohne Änderung)" -ForegroundColor DarkGray
      }
    }
  }
  if ($letzter.status -eq "completed" -and $letzter.conclusion -eq "failure") {
    [void]$warnungen.Add("$($wf.Name): letzter Lauf fehlgeschlagen")
  }
  $juengster = $runs | Where-Object { $_.event -ne "pull_request" } | Select-Object -First 1
  if ($wf.MaxStunden -gt 0 -and (Alter $juengster.created_at) -gt $wf.MaxStunden) {
    [void]$warnungen.Add("$($wf.Name): seit über $($wf.MaxStunden) Stunden kein Lauf — Auslöser prüfen")
  }
}

# Offene Pull Requests und Issues der Formatwache
Write-Host ""
Write-Host "Offen (Label formatwache)" -ForegroundColor White
try {
  # Windows PowerShell 5.1 reicht eine leere Liste als ein (leeres) Objekt weiter —
  # deshalb nur Einträge mit Nummer zählen.
  # Ein Zweigname „formatwache/…“ allein beweist nichts: Jeder kann ihn in einem Fork
  # anlegen. Echt ist ein PR nur aus DIESEM Repository und mit dem Label „formatwache“
  # (Labels setzen nur Berechtigte). Andere erscheinen als Warnung (SEC-05).
  $kandidaten = @(Api "pulls?state=open&per_page=50" | ForEach-Object { $_ } |
           Where-Object { $_.number -and $_.head.ref -like "formatwache/*" })
  $prs = @($kandidaten | Where-Object {
           $_.head.repo -and $_.head.repo.full_name -eq $Repo -and
           (@($_.labels | ForEach-Object { $_.name }) -contains "formatwache") })
  $fremd = @($kandidaten | Where-Object { $prs -notcontains $_ })
  $iss = @(Api "issues?state=open&labels=formatwache&per_page=50" | ForEach-Object { $_ } |
           Where-Object { $_.number -and -not $_.pull_request })
  if ($prs.Count -eq 0 -and $iss.Count -eq 0 -and $fremd.Count -eq 0) { Write-Host "  nichts offen" -ForegroundColor Green }
  foreach ($p in $prs) { Write-Host "  PR #$($p.number)  $(Sauber $p.title)  $(Sauber $p.html_url)" -ForegroundColor Yellow }
  foreach ($i in $iss) { Write-Host "  Issue #$($i.number)  $(Sauber $i.title)  $(Sauber $i.html_url)" -ForegroundColor Yellow }
  foreach ($f in $fremd) {
    $von = if ($f.head.repo) { Sauber $f.head.repo.full_name } else { "gelöschtes Repository" }
    Write-Host "  ACHTUNG: PR #$($f.number) heißt wie die Formatwache, stammt aber NICHT von ihr ($von, $(Sauber $f.user.login)): $(Sauber $f.title)" -ForegroundColor Red
  }
  if ($prs.Count -or $iss.Count) { [void]$warnungen.Add("offene Pull Requests/Issues der Formatwache") }
  if ($fremd.Count) { [void]$warnungen.Add("fremder Pull Request mit Formatwache-Zweignamen — nicht zusammenführen") }
} catch {
  Write-Host "  nicht abrufbar: $($_.Exception.Message)" -ForegroundColor Yellow
}

# Termine
Write-Host ""
Write-Host "Termine" -ForegroundColor White
foreach ($t in $Termine) {
  $tage = [int][math]::Floor(($t.Datum - (Get-Date).Date).TotalDays)
  $f = "Gray"; if ($tage -le 30) { $f = "Yellow" }; if ($tage -le 7) { $f = "Red" }
  Write-Host ("  {0}  noch {1,4} Tage  {2}" -f $t.Datum.ToString("dd.MM.yyyy"), $tage, $t.Text) -ForegroundColor $f
  if ($tage -le 30) { [void]$warnungen.Add("Termin $($t.Datum.ToString('dd.MM.yyyy')): $($t.Text)") }
}

Write-Host ""
Write-Host ("=" * 78)
if ($warnungen.Count -eq 0) {
  Write-Host "Alles in Ordnung." -ForegroundColor Green
} else {
  Write-Host "Bitte ansehen:" -ForegroundColor Yellow
  foreach ($w in $warnungen) { Write-Host "  - $w" -ForegroundColor Yellow }
}
Write-Host ""
