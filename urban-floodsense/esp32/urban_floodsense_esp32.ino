/*
 * Urban FloodSense – ESP32 Sensor Node (Low-Latency Optimized Sketch)
 *
 * HARDWARE SAFETY WARNING (READ BEFORE WIRING):
 * - ESP32 GPIO pins operate at 3.3V logic and are NOT 5V tolerant.
 * - Standard HC-SR04 Echo pins output 5V! You MUST use a resistor voltage
 *   divider (e.g. 1k Ohm between Echo & GPIO, and 2k Ohm between GPIO & GND)
 *   to step 5V down to ~3.3V before connecting Echo to an ESP32 GPIO pin.
 * - Verify your specific sensor module's VCC and Echo voltage requirements.
 *
 * WIRING (HC-SR04 / JSN-SR04T):
 * - Sensor VCC  -> 5V (VIN on ESP32 DevKit when powered via USB)
 * - Sensor GND  -> GND
 * - Sensor TRIG -> GPIO 5
 * - Sensor ECHO -> Voltage Divider (5V -> 3.3V) -> GPIO 18
 *
 * OPTIONAL GPS (NEO-6M via HardwareSerial2):
 * - Set USE_GPS_MODULE to true and connect GPS TX -> GPIO 16 (RX2), RX -> GPIO 17 (TX2)
 * - Install TinyGPSPlus library in Arduino IDE if USE_GPS_MODULE is true.
 */

#include <WiFi.h>
#include <HTTPClient.h>

// ===================== USER CONFIGURATION =====================
const char* WIFI_SSID     = "YOUR_WIFI_NAME";
const char* WIFI_PASSWORD = "YOUR_WIFI_PASSWORD";

// Use your Windows laptop's local IPv4 address (run `ipconfig` in Command Prompt)
const char* SERVER_URL    = "http://10.46.181.208:8000/api/readings";

// Must match the registered Device ID and Token in FloodGuard
const char* DEVICE_ID     = "BUS.REAL";
const char* DEVICE_TOKEN  = "ufs_aO0PAsA9lwrggCrQQGhS8rTy1yraNzW6";

// Ultrasonic Sensor Pins
const int TRIG_PIN = 5;
const int ECHO_PIN = 18;

// Calibration (also configured on the backend)
const float MOUNTING_HEIGHT_CM = 70.0;

// Location Configuration (set USE_GPS_MODULE = true if NEO-6M GPS is connected)
const bool  USE_GPS_MODULE = false;
const float FIXED_LATITUDE  = 12.9784;
const float FIXED_LONGITUDE = 80.2186;

// Send interval in milliseconds (5000 ms = 5 seconds)
const unsigned long SEND_INTERVAL_MS = 5000;
// ==============================================================

#if false // Change to `#if true` if USE_GPS_MODULE is true and TinyGPSPlus is installed
#include <TinyGPSPlus.h>
TinyGPSPlus gps;
HardwareSerial gpsSerial(2);
#endif

WiFiClient wifiClient;
HTTPClient http;
bool httpInitialized = false;

unsigned long lastSendTime = 0;
unsigned long lastReconnectAttempt = 0;
float lastTxLatencyMs = -1.0f;

void connectWiFi() {
  if (WiFi.status() == WL_CONNECTED) return;

  unsigned long now = millis();
  if (lastReconnectAttempt != 0 && (now - lastReconnectAttempt) < 3000) {
    return;
  }
  lastReconnectAttempt = now;

  Serial.print("[WiFi] Connecting to ");
  Serial.println(WIFI_SSID);
  WiFi.mode(WIFI_STA);
  WiFi.setSleep(false); // Disable modem sleep for consistently low Wi-Fi RTT
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);

  int attempts = 0;
  while (WiFi.status() != WL_CONNECTED && attempts < 20) {
    delay(250);
    Serial.print(".");
    attempts++;
  }
  Serial.println();

  if (WiFi.status() == WL_CONNECTED) {
    Serial.print("[WiFi] Connected! IP: ");
    Serial.println(WiFi.localIP());
    Serial.printf("[WiFi] RSSI: %d dBm | Target: %s | Device: %s\n",
                  WiFi.RSSI(), SERVER_URL, DEVICE_ID);
  } else {
    Serial.printf("[WiFi] Connection failed (status=%d). Will retry.\n", WiFi.status());
  }
}

float readSinglePingCm() {
  digitalWrite(TRIG_PIN, LOW);
  delayMicroseconds(2);
  digitalWrite(TRIG_PIN, HIGH);
  delayMicroseconds(10);
  digitalWrite(TRIG_PIN, LOW);

  // Timeout 24ms (~410 cm max range) to avoid long blocking waits
  unsigned long duration = pulseIn(ECHO_PIN, HIGH, 24000UL);
  if (duration == 0) {
    return -1.0f;
  }
  return (duration * 0.0343f) * 0.5f;
}

// Fast 3-ping median filter (<35ms total) to reject single-ping HC-SR04 multipath spikes
float readUltrasonicMedianCm() {
  float samples[3];
  int validCount = 0;

  for (int i = 0; i < 3; i++) {
    float d = readSinglePingCm();
    if (d >= 2.0f && d <= 410.0f) {
      samples[validCount++] = d;
    }
    if (i < 2) delay(10); // Brief settle between pings to avoid echo ringing
  }

  if (validCount == 0) return -1.0f;
  if (validCount == 1) return samples[0];
  if (validCount == 2) return (samples[0] + samples[1]) * 0.5f;

  // Sort 3 elements in-place and return median
  if (samples[0] > samples[1]) { float t = samples[0]; samples[0] = samples[1]; samples[1] = t; }
  if (samples[1] > samples[2]) { float t = samples[1]; samples[1] = samples[2]; samples[2] = t; }
  if (samples[0] > samples[1]) { float t = samples[0]; samples[0] = samples[1]; samples[1] = t; }
  return samples[1];
}

void ensureHttpClient() {
  if (httpInitialized && http.connected()) return;
  if (httpInitialized) {
    http.end();
    httpInitialized = false;
  }
  http.setReuse(true);
  http.setTimeout(3000);
  if (http.begin(wifiClient, SERVER_URL)) {
    httpInitialized = true;
  }
}

void setup() {
  Serial.begin(115200);
  pinMode(TRIG_PIN, OUTPUT);
  pinMode(ECHO_PIN, INPUT);
  digitalWrite(TRIG_PIN, LOW);

  connectWiFi();
  ensureHttpClient();
}

void loop() {
  unsigned long now = millis();
  if (now - lastSendTime < SEND_INTERVAL_MS) {
    return; // Non-blocking wait (no unnecessary delay(100))
  }

  if (WiFi.status() != WL_CONNECTED) {
    httpInitialized = false;
    connectWiFi();
    if (WiFi.status() != WL_CONNECTED) return;
  }

  float rawDistance = readUltrasonicMedianCm();
  unsigned long sensorGeneratedMs = millis();

  if (rawDistance < 0) {
    lastSendTime = sensorGeneratedMs;
    Serial.println("[Sensor] Timeout or invalid echo reading.");
    return;
  }

  float previewDepth = MOUNTING_HEIGHT_CM - rawDistance;
  if (previewDepth < 0) previewDepth = 0;

  ensureHttpClient();
  if (!httpInitialized) {
    lastSendTime = millis();
    Serial.println("[HTTP] Failed to initialize HTTPClient.");
    return;
  }

  unsigned long txStartedMs = millis();
  unsigned long sensorToTxMs = txStartedMs - sensorGeneratedMs;

  char payload[320];
  if (USE_GPS_MODULE) {
    snprintf(
      payload,
      sizeof(payload),
      "{\"device_id\":\"%s\",\"raw_distance\":%.2f,\"latitude\":%.6f,\"longitude\":%.6f,"
      "\"sensor_uptime_ms\":%lu,\"tx_started_ms\":%lu,\"last_tx_latency_ms\":%.2f}",
      DEVICE_ID, rawDistance, FIXED_LATITUDE, FIXED_LONGITUDE,
      sensorGeneratedMs, txStartedMs, lastTxLatencyMs
    );
  } else {
    snprintf(
      payload,
      sizeof(payload),
      "{\"device_id\":\"%s\",\"raw_distance\":%.2f,"
      "\"sensor_uptime_ms\":%lu,\"tx_started_ms\":%lu,\"last_tx_latency_ms\":%.2f}",
      DEVICE_ID, rawDistance,
      sensorGeneratedMs, txStartedMs, lastTxLatencyMs
    );
  }

  http.addHeader("Content-Type", "application/json");
  http.addHeader("Connection", "keep-alive");
  http.addHeader("X-Device-Token", DEVICE_TOKEN);

  int httpCode = http.POST((uint8_t*)payload, strlen(payload));
  unsigned long txDoneMs = millis();
  lastSendTime = txDoneMs;

  if (httpCode > 0) {
    lastTxLatencyMs = (float)(txDoneMs - txStartedMs);
    String response = http.getString();
    Serial.printf(
      "[Telemetry] raw=%.2fcm depth=%.2fcm | sensor_prep=%lums http_rtt=%.0fms | HTTP %d -> %s\n",
      rawDistance, previewDepth, sensorToTxMs, lastTxLatencyMs, httpCode, response.c_str()
    );
  } else {
    Serial.printf("[HTTP] Failed (code=%d): %s — resetting keep-alive socket\n",
                  httpCode, http.errorToString(httpCode).c_str());
    http.end();
    httpInitialized = false;
  }
}
