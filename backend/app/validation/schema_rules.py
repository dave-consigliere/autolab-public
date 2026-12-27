"""Schema-level scientific assumptions, extracted without stricter checks."""


def validate_general_schema_assumption(num, den, duration):
    """Document the current expectation of transfer-function arrays."""
    return num, den, duration


def validate_step_schema_assumption(K, dynamic_param, duration):
    """Document step-model schema assumptions without changing acceptance."""
    return K, dynamic_param, duration


def validate_transfer_function_assumption(num, den):
    """Document naming-level assumption for transfer-function inputs."""
    return num, den
