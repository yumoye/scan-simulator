# Imaging Simulator

A free practice console for radiographers, covering X-ray, CT and MRI in English and Chinese.

**Try it: https://scan.biomedcloud.org**

Trainees check the patient, position, set parameters, scan and judge the images. Every step is scored. There are guided, practice and exam modes, with parameter names for GE, Siemens, Philips and United Imaging.

> For teaching only. Not for diagnosis or for scanning real patients. All cases are fictional. Vendor parameter names come from public material and were not checked by the vendors.

## Run on your computer

```
python3 -m http.server 8000 -d web
```

Open http://localhost:8000. There are no accounts; records stay in your browser.

## Run on a server with accounts

You need Docker, a domain pointing to the server, and ports 80 and 443 open.

1. `cp .env.example .env && chmod 600 .env`, then set `SITE` to your domain and `SETUP_TOKEN` to the output of `openssl rand -hex 24`.
2. `mkdir -p data && sudo chown 10001 data`
3. `docker compose up -d --build`
4. Open `https://your-domain/#/setup` and create the administrator.
5. Clear `SETUP_TOKEN` in `.env` and run `docker compose up -d` again.

To update, replace the files and repeat step 3. Accounts and results are in `data/`, with daily backups in `data/backups/`; also copy them to another disk.

Scores are computed in the browser and can be forged, so do not use them alone for formal certification.

## Test

```
pip install pytest httpx -r server/requirements.txt
pytest tests
```

## Data

The virtual patients come from public scans. Sources and licences are in [DATA_LICENSES.md](DATA_LICENSES.md).
