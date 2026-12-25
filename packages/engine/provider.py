"""One bounded retry budget per operation; SDK retries are disabled."""
import os
import random
import time
import httpx
from google import genai
from google.genai import types


class ProviderFailure(RuntimeError):
    def __init__(self, category):
        self.category = category
        super().__init__('AI provider temporarily unavailable' if category == 'temporary'
                         else 'AI provider configuration or request rejected')


def failure_category(error):
    if isinstance(error, ProviderFailure):
        return error.category
    code = getattr(error, 'code', None) or getattr(error, 'status_code', None)
    if code in (408, 429, 500, 502, 503, 504) or isinstance(error, (TimeoutError, ConnectionError, httpx.TimeoutException, httpx.TransportError)):
        return 'temporary'
    return 'permanent'


def generate(contents, config):
    from packages.engine import bridge
    local = bridge.generate(contents, config)
    if local is not None:
        return local
    from packages.engine.local_ai import route, generate_local
    return route(lambda: generate_local(contents, config), lambda: _gemini(contents, config))


def _gemini(contents, config):
    key, primary = os.getenv('GEMINI_API_KEY'), os.getenv('GEMINI_MODEL')
    if not key or not primary:
        raise ProviderFailure('permanent')
    models = list(dict.fromkeys([primary] + [m.strip() for m in os.getenv('GEMINI_FALLBACK_MODELS', '').split(',') if m.strip()]))
    attempts = max(1, min(6, int(os.getenv('GEMINI_MAX_ATTEMPTS', '3'))))
    timeout = max(1000, min(120000, int(os.getenv('GEMINI_TIMEOUT_MS', '45000'))))
    with genai.Client(api_key=key, http_options=types.HttpOptions(timeout=timeout,
                         retry_options=types.HttpRetryOptions(attempts=1))) as client:
        model_index = 0
        for attempt in range(attempts):
            try:
                return client.models.generate_content(model=models[model_index], contents=contents, config=config)
            except Exception as error:
                category = failure_category(error)
                code = getattr(error, 'code', None) or getattr(error, 'status_code', None)
                # A missing model can use an explicitly configured fallback; invalid credentials cannot.
                fallback = code == 404 and model_index + 1 < len(models)
                if attempt + 1 >= attempts or (category != 'temporary' and not fallback):
                    raise ProviderFailure(category) from None
                if fallback or (category == 'temporary' and model_index + 1 < len(models)):
                    model_index += 1
                time.sleep(random.uniform(0.5, 1.0) * min(8.0, 2.0 ** attempt))
