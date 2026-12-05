#!/usr/bin/env python3
import base64
import getpass
import subprocess


secret_keys = (
    "routes-database-url",
    "fleet-database-url",
    "reservations-database-url",
)

encoded = {
    key: base64.b64encode(
        getpass.getpass(f"Enter {key} (must include sslmode=require): ").encode()
    ).decode()
    for key in secret_keys
}

manifest = "\n".join(
    [
        "apiVersion: v1",
        "kind: Secret",
        "metadata:",
        "  name: vianexo-database",
        "  namespace: vianexo",
        "type: Opaque",
        "data:",
        *(f"  {key}: {value}" for key, value in encoded.items()),
        "",
    ]
)

subprocess.run(
    ["kubectl", "apply", "--filename", "-"],
    input=manifest,
    text=True,
    check=True,
)
