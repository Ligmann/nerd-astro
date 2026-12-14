# Only Python and the libraries. The program is mounted read only from /srv/apps/nerd-astro-cms,
# so a new version of the CMS needs only a restart of the container.
FROM python:3.13-slim
RUN apt-get update && apt-get -y upgrade && rm -rf /var/lib/apt/lists/*
COPY requirements.txt /tmp/requirements.txt
RUN pip install --no-cache-dir --no-compile --require-hashes --only-binary :all: --no-deps -r /tmp/requirements.txt \
 && pip uninstall -y --root-user-action=ignore pip && rm /tmp/requirements.txt
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
WORKDIR /app
USER 10001:33
CMD ["python", "app.py"]
