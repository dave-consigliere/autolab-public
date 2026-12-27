import math


def _assert_time_series_payload(data: dict) -> None:
    assert "time" in data
    assert "amplitude" in data
    assert isinstance(data["time"], list)
    assert isinstance(data["amplitude"], list)
    assert len(data["time"]) == 500
    assert len(data["amplitude"]) == 500


def _assert_frequency_payload(data: dict) -> None:
    required = {"omega", "magnitude", "phase", "real", "imag"}
    assert required.issubset(data.keys())
    for key in required:
        assert isinstance(data[key], list)
        assert len(data[key]) == 1000


def test_first_order_contract(client):
    response = client.post(
        "/simulate/first-order",
        json={"K": 2.0, "tau": 1.5, "duration": 10.0},
    )
    assert response.status_code == 200
    payload = response.json()
    _assert_time_series_payload(payload)
    assert set(payload.keys()) == {"time", "amplitude"}


def test_second_order_contract_with_metrics(client):
    response = client.post(
        "/simulate/second-order",
        json={"K": 2.0, "omega_n": 5.0, "zeta": 0.4, "duration": 10.0},
    )
    assert response.status_code == 200
    payload = response.json()
    _assert_time_series_payload(payload)
    assert set(payload.keys()) == {"time", "amplitude", "metrics"}
    assert set(payload["metrics"].keys()) == {"overshoot", "tr_5", "tm"}


def test_pid_contract(client):
    response = client.post(
        "/simulate/pid",
        json={
            "process_K": 2.0,
            "process_tau": 1.5,
            "Kp": 2.0,
            "Ki": 1.0,
            "Kd": 0.0,
            "duration": 10.0,
            "dist_time": 5.0,
            "dist_amp": 0.0,
        },
    )
    assert response.status_code == 200
    payload = response.json()
    _assert_time_series_payload(payload)
    assert set(payload.keys()) == {"time", "amplitude"}


def test_general_contract_with_metrics(client):
    response = client.post(
        "/simulate/general",
        json={"num": [1.0], "den": [1.0, 2.0, 5.0], "duration": 10.0},
    )
    assert response.status_code == 200
    payload = response.json()
    _assert_time_series_payload(payload)
    assert set(payload.keys()) == {"time", "amplitude", "metrics"}
    assert set(payload["metrics"].keys()) == {"overshoot", "tr_5", "tm"}


def test_frequency_contract_and_finite_values(client):
    response = client.post(
        "/simulate/frequency",
        json={"K": 2.0, "omega_n": 5.0, "zeta": 0.4},
    )
    assert response.status_code == 200
    payload = response.json()
    _assert_frequency_payload(payload)
    assert set(payload.keys()) == {"omega", "magnitude", "phase", "real", "imag"}

    # Current happy-path behavior returns finite values for this nominal input.
    sample_indices = [0, 1, 10, 100, 500, 999]
    for idx in sample_indices:
        assert math.isfinite(payload["omega"][idx])
        assert math.isfinite(payload["magnitude"][idx])
        assert math.isfinite(payload["phase"][idx])
        assert math.isfinite(payload["real"][idx])
        assert math.isfinite(payload["imag"][idx])


def test_frequency_zero_gain_currently_returns_500(client_no_raise):
    # Freeze current edge-case behavior: K=0 induces -inf magnitude and JSON serialization fails.
    response = client_no_raise.post(
        "/simulate/frequency",
        json={"K": 0.0, "omega_n": 5.0, "zeta": 0.4},
    )
    assert response.status_code == 500
    assert "Internal Server Error" in response.text
