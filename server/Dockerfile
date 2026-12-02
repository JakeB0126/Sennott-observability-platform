FROM python:3.10-slim

ENV PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1

WORKDIR /app/server

COPY requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt

COPY main.py azure_readings.py ./

CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8000", "--no-access-log"]
