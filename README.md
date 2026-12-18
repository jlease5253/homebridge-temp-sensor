# Homebridge Mocreo Temperature Sensor

Exposes a Mocreo Sensor System temperature node as a HomeKit temperature sensor through Homebridge, so it can appear in Apple Home.

## Install on your Homebridge host

This package is private (not on npm). Install it from GitHub on the machine that runs Homebridge.

On **macOS**, `hb-service add` is not supported (`Plugin management is not supported on your platform using hb-service`). Use global npm instead, then restart the service:

```shell
npm install -g --unsafe-perm github:jlease5253/homebridge-temp-sensor#cursor/homebridge-temp-sensor-online-d111
hb-service restart
```

After this branch is merged, drop the `#cursor/homebridge-temp-sensor-online-d111` suffix.

From the Homebridge UI you can also use **Plugins → … (three dots) → Install from GitHub / npm** with:

```text
github:jlease5253/homebridge-temp-sensor#cursor/homebridge-temp-sensor-online-d111
```

If `npm` asks for GitHub credentials, sign in (the repo is private). Use the same Node.js binary Homebridge uses (`which node` / `which npm`). On Raspberry Pi / apt / Synology images, `sudo hb-service add github:jlease5253/homebridge-temp-sensor` still works.

## Configure the accessory

In Homebridge UI, add **TempSensor**, or put this in `config.json` under `accessories`:

```json
{
  "accessory": "TempSensor",
  "name": "Mocreo Temperature",
  "apiUrl": "https://api.sync-sign.com/v2",
  "username": "YOUR_MOCREO_EMAIL",
  "password": "YOUR_MOCREO_PASSWORD",
  "nodeId": "YOUR_NODE_ID",
  "limit": 1
}
```

| Field | Meaning |
| --- | --- |
| `apiUrl` | Sensor System v2 base (`https://api.sync-sign.com/v2`) or a full samples URL. `{nodeId}` in the path is substituted. |
| `username` / `password` | Mocreo Sensor App login. The plugin logs in, refreshes the access token at about 80% of its lifetime, and retries once on HTTP 401. |
| `nodeId` | Sensor node ID (often a MAC address). |
| `limit` | History samples to fetch. `1` is enough for the live reading. |

Access and refresh tokens are saved under the Homebridge storage directory as `homebridge-temp-sensor-auth.json` (mode `600`). Passwords stay in `config.json` only. You should not need to paste a Bearer token again after setup.

The plugin polls every 5 minutes and reports **Celsius** to HomeKit. Apple Home converts to Fahrenheit if your phone is set that way.

## Show it in Apple Home

1. Homebridge must be running on the same LAN (or VPN) as your iPhone.
2. If this bridge is not paired yet, open **Home → Add Accessory** and scan the Homebridge QR / enter the bridge PIN.
3. After pairing (or after a restart of an already-paired bridge), **Mocreo Temperature** should appear as a temperature sensor.

If the tile stays missing, check the Homebridge log for `Initializing accessory`, `Mocreo token login succeeded`, and `Updated temperature`. Failed login/refresh or a missing `apiUrl` will keep the reading at 0°C until a poll succeeds.

## Develop

```shell
npm install
npm run build
npm test
```

`npm run watch` starts Homebridge against `./test/hbConfig` (use a real token/nodeId there if you want live data).
