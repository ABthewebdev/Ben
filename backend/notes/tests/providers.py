from notes.organize import ProviderError, ProviderTimeout


def timeout_provider(body, columns):
    raise ProviderTimeout()


def invalid_provider(body, columns):
    return [{"columnIndex": 9, "cardTexts": ["Nope"]}]


def exploding_provider(body, columns):
    raise ProviderError("should not be called")
