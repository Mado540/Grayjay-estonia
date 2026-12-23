#!/usr/bin/env python3
"""Assemble UnifiedScript.js (single-file, signed-ready) from sub-source files.

Sources:
  JupiterMain.js + JupiterSearch.js + JupiterVideo.js + DroneAdditions.js
      -> wrapped in createJupiterDroneSource(source)
  DuoplayScript.js
      -> wrapped in createDuoplaySource(source)
  Go3Script.js
      -> wrapped in createGo3Source(source)
  UnifiedDelegation.js
      -> top-level unified source delegation (merged home/search, dispatch)

The drone server URL inside DroneAdditions.js is replaced with a live
lookup: at plugin load it fetches DroneScript.js from GitHub (whose
DRONE_SERVER_URL is kept current by the tunnel-restart automation on
the mad server) and uses that value.

After building, sign UnifiedScript.js (same key as Duoplay) and bump
the version in UnifiedConfig.json, e.g.:
  openssl dgst -sha512 -sign <private.pem> UnifiedScript.js | base64 -w0
"""
import pathlib
import re
import sys

base = pathlib.Path(__file__).resolve().parent


def read(name: str) -> str:
    return (base / name).read_text(encoding="utf-8")


jupiter_drone = "\n".join(
    [
        read("JupiterMain.js"),
        read("JupiterSearch.js"),
        read("JupiterVideo.js"),
        read("DroneAdditions.js"),
    ]
)

live_snippet = '''var DRONE_SERVER_URL = "https://youth-providers-improve-pleasant.trycloudflare.com";
try {
  var _dsResp = http.GET("https://raw.githubusercontent.com/Mado540/Grayjay-estonia/refs/heads/main/DroneScript.js", {}, false);
  var _dsMatch = _dsResp && _dsResp.body ? String(_dsResp.body).match(/var DRONE_SERVER_URL = "([^"]+)"/) : null;
  if (_dsMatch && _dsMatch[1]) DRONE_SERVER_URL = _dsMatch[1];
} catch (e) {}
if (typeof globalThis !== "undefined") { globalThis.__DRONE_SERVER_URL = DRONE_SERVER_URL; }'''

jupiter_drone, replacements = re.subn(
    r'var DRONE_SERVER_URL = ".*?";',
    lambda m: live_snippet,
    jupiter_drone,
    count=1,
)
if replacements != 1:
    sys.exit("ERROR: DRONE_SERVER_URL declaration not found in DroneAdditions.js")

duoplay = read("DuoplayScript.js")
go3 = read("Go3Script.js")
delegation = read("UnifiedDelegation.js")

header = """// ÜHTNE ALLIKAS (koostatud fail, genereeritud build-unified.py-ga):
// ERR Jupiter + droonivideod, Duoplay ja Go3 ühes Grayjay plugina skriptis.
// Ära muuda seda faili käsitsi — muuda allikafaile ja käivita build-unified.py,
// siis allkirjasta uuesti (sama võtmega mis Duoplay) ja tõsta UnifiedConfig versiooni.
"""

out = (
    header
    + "\nfunction createJupiterDroneSource(source) {\n"
    + jupiter_drone
    + "\n}\n\nfunction createDuoplaySource(source) {\n"
    + duoplay
    + "\n}\n\nfunction createGo3Source(source) {\n"
    + go3
    + "\n}\n\nvar subA = {};\ncreateJupiterDroneSource(subA);\nvar subB = {};\ncreateDuoplaySource(subB);\nvar subC = {};\ncreateGo3Source(subC);\n\n"
    + delegation
)

if "eval(" in out:
    sys.exit("ERROR: bundled output contains eval(")

(base / "UnifiedScript.js").write_text(out, encoding="utf-8")
print(f"UnifiedScript.js written: {len(out)} bytes")
