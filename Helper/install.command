#!/bin/zsh
set -eu
cd "${0:A:h}"
host="com.guglielmofonda.prose"
extension="${PWD:h}/Prose"
id=$(printf '%s' "$extension" | /usr/bin/shasum -a 256 | /usr/bin/cut -c 1-32 | /usr/bin/tr '0-9a-f' 'a-p')
umask 077
/usr/bin/swiftc ProseHost.swift -o ProseHost
for browser in 'Arc/User Data' 'Google/Chrome' 'Aside'; do
  base="$HOME/Library/Application Support/$browser"
  [[ -d "$base" ]] || continue
  dir="$base/NativeMessagingHosts"
  mkdir -p "$dir"
  /usr/bin/plutil -create xml1 "$dir/$host.json"
  /usr/bin/plutil -insert name -string "$host" "$dir/$host.json"
  /usr/bin/plutil -insert description -string 'Prose for Gmail local helper' "$dir/$host.json"
  /usr/bin/plutil -insert path -string "$PWD/ProseHost" "$dir/$host.json"
  /usr/bin/plutil -insert type -string stdio "$dir/$host.json"
  /usr/bin/plutil -insert allowed_origins -json "[\"chrome-extension://$id/\"]" "$dir/$host.json"
  /usr/bin/plutil -convert json "$dir/$host.json"
  echo "Registered Prose for $browser ($id)"
done
