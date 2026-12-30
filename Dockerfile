FROM python:3.13-slim
WORKDIR /srv
COPY server/requirements.txt server/
RUN pip install --no-cache-dir -r server/requirements.txt && useradd -u 10001 -M app && mkdir /data && chown app /data
COPY server/app.py server/
COPY web web
ENV DATA_DIR=/data WEB_DIR=/srv/web PYTHONUNBUFFERED=1
USER app
VOLUME /data
WORKDIR /srv/server
HEALTHCHECK --interval=30s --timeout=5s CMD ["python", "-c", "import urllib.request as u; u.urlopen('http://127.0.0.1:8000/api/health', timeout=4)"]
# Only Caddy can reach this port, so the client address it forwards can be trusted
CMD ["uvicorn", "app:app", "--host", "0.0.0.0", "--port", "8000", "--proxy-headers", "--forwarded-allow-ips", "*", "--no-server-header", "--no-access-log"]
