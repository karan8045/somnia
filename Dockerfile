FROM python:3.12-slim
WORKDIR /srv
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt && useradd -m somnia && mkdir /journal && chown somnia /journal
COPY backend ./backend
USER somnia
ENV SOMNIA_DATA=/journal
CMD ["uvicorn","backend.main:app","--host","0.0.0.0","--port","8000","--ws-max-size","4096"]
