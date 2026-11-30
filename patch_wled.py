import pathlib
import sys

root = pathlib.Path(sys.argv[1])

def patch_file(rel: str, replacements: list[tuple[str, str]]) -> None:
    p = root / rel
    text = p.read_text(encoding="utf-8")
    for old, new in replacements:
        assert old in text, f"Target not found in {rel}: {old!r}"
        text = text.replace(old, new, 1)
    p.write_text(text, encoding="utf-8")
    print(f"Patched {rel} OK")

patch_file("platformio.ini", [
    (
        "marvinroger/AsyncMqttClient @ 0.9.0",
        "https://github.com/marvinroger/async-mqtt-client.git#e9cc6ca378b9b30785d1a4748d09b2bd440a4168",
    ),
])

patch_file("wled00/mqtt.cpp", [
    (
        "#define MQTT_KEEP_ALIVE_TIME 60",
        "#define MQTT_KEEP_ALIVE_TIME 20",
    ),
    (
        "static void onMqttMessage(",
        """static void onMqttDisconnect(AsyncMqttClientDisconnectReason reason)
{
  (void)reason;
  DEBUG_PRINTLN(F("MQTT disconnected"));
  unsigned long now = millis();
  lastMqttReconnectAttempt = (now > 20000UL) ? (now - 20000UL) : now;
}


static void onMqttMessage(""",
    ),
    (
        "    mqtt->onConnect(onMqttConnect);",
        "    mqtt->onConnect(onMqttConnect);\n    mqtt->onDisconnect(onMqttDisconnect);",
    ),
    (
        "if (mqttUser[0] && mqttPass[0]) mqtt->setCredentials(mqttUser, mqttPass);",
        "if (mqttUser[0]) mqtt->setCredentials(mqttUser, mqttPass[0] ? mqttPass : nullptr);",
    ),
])

patch_file("wled00/set.cpp", [
    (
        '    retainMqttMsg = request->hasArg(F("RT"));',
        '    retainMqttMsg = request->hasArg(F("RT"));\n    if (mqtt != nullptr) { mqtt->disconnect(true); }\n    lastMqttReconnectAttempt = 0;',
    ),
])

patch_file("wled00/wled.h", [
    (
        "#define VERSION 2605010",
        "#define VERSION 2606301",
    ),
])
