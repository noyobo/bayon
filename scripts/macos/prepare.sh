#!/bin/bash
# Prepare the app before codesigning. The updater carries the same CLI as the installer.
set -euo pipefail
app=$1
out=$2
version=$3
base=$(cd "$(dirname "$0")" && pwd)
cli="$base/../../apps/desktop/src-tauri/cli"
mkdir -p "$out" "$app/Contents/Resources"
launcher="$app/Contents/Resources/bayon-cli"
sed -e 's|@APP@|/Applications/Bayon.app|' -e 's|@KIND@|app|' -e "/^@HELP@$/r $cli/help.txt" -e '/^@HELP@$/d' "$cli/bayon.sh" > "$launcher"
chmod 755 "$launcher"
pkgbuild --nopayload --scripts "$base/cli" --identifier dev.bayon.cli --version "$version" "$out/cli.pkg"

minimum=$(/usr/libexec/PlistBuddy -c 'Print :LSMinimumSystemVersion' "$app/Contents/Info.plist")
[[ "$minimum" =~ ^[0-9]+(\.[0-9]+){1,2}$ ]]
cat > "$out/Distribution.xml" <<XML
<installer-gui-script minSpecVersion="2">
  <title>Bayon</title>
  <options customize="always" require-scripts="false" hostArchitectures="arm64,x86_64"/>
  <domains enable_anywhere="false" enable_currentUserHome="false" enable_localSystem="true"/>
  <volume-check><allowed-os-versions><os-version min="$minimum"/></allowed-os-versions></volume-check>
  <choices-outline><line choice="app"/><line choice="cli"/></choices-outline>
  <choice id="app" title="Bayon" start_selected="true" start_enabled="false">
    <pkg-ref id="dev.bayon.app"/>
  </choice>
  <choice id="cli" title="Bayon command line tool" start_selected="true"
          description="Install /usr/local/bin/bayon if the name is available.">
    <pkg-ref id="dev.bayon.cli"/>
  </choice>
  <pkg-ref id="dev.bayon.app" version="$version">app.pkg</pkg-ref>
  <pkg-ref id="dev.bayon.cli" version="$version">cli.pkg</pkg-ref>
</installer-gui-script>
XML
