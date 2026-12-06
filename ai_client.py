"""Server-side client for one configured OpenAI-compatible chat endpoint."""
from dataclasses import dataclass
import http.client
import json
import re
import socket
import time
from urllib.error import HTTPError, URLError
from urllib.parse import urlsplit
from urllib.request import HTTPRedirectHandler, Request, build_opener


class GenerationError(Exception):
    """Only contains a stable category suitable for application logs."""


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


@dataclass(frozen=True)
class Completion:
    text: str
    model: str
    input_tokens: int | None
    output_tokens: int | None
    total_tokens: int | None


def complete(config, messages, *, max_tokens=None):
    if not config['AI_API_KEY']:
        raise GenerationError('credentials')
    base = config['AI_BASE_URL'].rstrip('/')
    parsed = urlsplit(base)
    if (parsed.scheme != 'https' or not parsed.hostname or parsed.username or parsed.password
            or parsed.query or parsed.fragment):
        raise GenerationError('configuration')
    if config['AI_PROVIDER'] == 'cloudru' and base != 'https://foundation-models.api.cloud.ru/v1':
        raise GenerationError('configuration')
    request = Request(base + '/chat/completions', method='POST', headers={
        'Authorization': 'Bearer ' + config['AI_API_KEY'],
        'Content-Type': 'application/json',
        'Accept': 'application/json',
    }, data=json.dumps({
        'model': config['AI_MODEL'], 'messages': messages,
        'max_tokens': max_tokens or config['AI_MAX_OUTPUT_TOKENS'], 'stream': False,
    }, ensure_ascii=False).encode('utf-8'))
    try:
        # The provider sends one JSON document. No redirects or automatic retries.
        deadline = time.monotonic() + config['AI_TIMEOUT']
        with build_opener(NoRedirect()).open(request, timeout=config['AI_TIMEOUT']) as response:
            data = bytearray()
            while chunk := response.read1(16384):
                data.extend(chunk)
                if time.monotonic() >= deadline:
                    raise GenerationError('timeout')
                if len(data) > 512_000:
                    raise GenerationError('invalid_response')
        if time.monotonic() >= deadline:
            raise GenerationError('timeout')
    except HTTPError as exc:
        code = exc.code
        exc.close()
        categories = {401: 'credentials', 402: 'billing', 403: 'forbidden', 404: 'model_unavailable',
                      408: 'timeout', 429: 'provider_limit'}
        raise GenerationError(categories.get(code, 'provider_unavailable' if code >= 500 else 'provider_rejected')) from None
    except (TimeoutError, socket.timeout):
        raise GenerationError('timeout') from None
    except URLError as exc:
        raise GenerationError('timeout' if isinstance(exc.reason, TimeoutError) else 'network') from None
    except (OSError, http.client.HTTPException):
        raise GenerationError('network') from None

    try:
        payload = json.loads(data)
        choice = payload['choices'][0]
        if choice.get('finish_reason') != 'stop':
            raise GenerationError('incomplete')
        content = choice['message']['content']
        if not isinstance(content, str):
            raise GenerationError('invalid_response')
        # Some compatible endpoints include thinking tags in content as well as a separate field.
        text = re.sub(r'<(think|analysis|reasoning)(?:\s[^>]*)?>.*?(?:</\1\s*>|\Z)', '', content,
                      flags=re.IGNORECASE | re.DOTALL).strip()
        if not text or len(text) > 20000:
            raise GenerationError('invalid_response')
        usage = payload.get('usage') or {}
        model = payload.get('model') or config['AI_MODEL']
        if not isinstance(model, str) or not re.fullmatch(r'[A-Za-z0-9._:/-]{1,160}', model):
            raise GenerationError('invalid_response')
        tokens = [usage.get(key) for key in ('prompt_tokens', 'completion_tokens', 'total_tokens')]
        if max_tokens is None and type(tokens[1]) is int and tokens[1] > config['AI_MAX_OUTPUT_TOKENS']:
            raise GenerationError('incomplete')
        return Completion(text, model, *(n if type(n) is int and n >= 0 else None for n in tokens))
    except (ValueError, KeyError, TypeError, IndexError, AttributeError):
        raise GenerationError('invalid_response') from None
