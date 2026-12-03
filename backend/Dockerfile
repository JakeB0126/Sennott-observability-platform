FROM python:3.10-slim

ENV PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1

WORKDIR /app/backend

COPY requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt

COPY data_loader.py govee_client.py import_csv.py floor_issue_policy.py live_priorities.py ./
COPY prediction/pipeline.py prediction/model.json prediction/model-6107.json ./prediction/

CMD ["python", "data_loader.py"]
