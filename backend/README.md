# Backend

Python 3.10: Sensor data pull (Govee Cloud API) every 10 minutes, Outdoor data (Open-Meteo) hourly.

`backend/.env`: Govee key and building coordinates.
`database/.env`: database credentials. Both are gitignored.

From the project root (Also launches database if it isn't up already):

```sh
docker compose up -d --build
docker compose logs -f backend
```
