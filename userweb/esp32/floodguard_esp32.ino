/*
 * FLOODGUARD 2.0 — ESP32 Road A Flood Monitoring Node
 *
 * Hardware (Road A only):
 *  - ESP32 with Wi-Fi
 *  - HC-SR04 Ultrasonic Sensor #1 (Primary water-level sensor)
 *  - HC-SR04 Ultrasonic Sensor #2 (Redundant water-level sensor)
 *  - IR Obstacle Sensor (Detects passing vehicle / debris obstruction)
 *  - Red LED, Green LED, Active Buzzer
 *
 * Sends HTTP POST JSON readings to the FLOODGUARD backend endpoint (/api/esp32-ingest).
 */

#include <WiFi.h>
#include <HTTPClient.h>

// ---- Wi-Fi & Backend Configuration ----
const char* WIFI_SSID = "YOUR_WIFI_SSID";
const char* WIFI_PASS = "YOUR_WIFI_PASSWORD";
const char* API_ENDPOINT = "https://your-vercel-app.vercel.app/api/esp32-ingest";
const char* DEVICE_API_KEY = "replace-with-strong-device-secret";
const char* ROAD_A_UUID = "11111111-1111-1111-1111-111111111111";

// ---- Pin Definitions ----
const int TRIG_1 = 5;
const int ECHO_1 = 18;
const int TRIG_2 = 17;
const int ECHO_2 = 16;
const int IR_PIN = 19;
const int RED_LED_PIN = 25;
const int GREEN_LED_PIN = 26;
const int BUZZER_PIN = 27;

// ---- Calibration (cm) ----
const float MOUNTING_HEIGHT_CM = 70.0;
const float YELLOW_THRESHOLD_CM = 14.0;
const float RED_THRESHOLD_CM = 28.0;
const unsigned long POST_INTERVAL_MS = 10000;

unsigned long lastPostTime = 0;

float readUltrasonicCm(int trigPin, int echoPin) {
  digitalWrite(trigPin, LOW);
  delayMicroseconds(2);
  digitalWrite(trigPin, HIGH);
  delayMicroseconds(10);
  digitalWrite(trigPin, LOW);

  long duration = pulseIn(echoPin, HIGH, 30000);
  if (duration == 0) return -1.0;
  return (duration * 0.0343f) / 2.0f;
}

void updateIndicators(const char* severity) {
  if (strcmp(severity, "RED") == 0) {
    digitalWrite(RED_LED_PIN, HIGH);
    digitalWrite(GREEN_LED_PIN, LOW);
    digitalWrite(BUZZER_PIN, HIGH);
  } else if (strcmp(severity, "YELLOW") == 0) {
    digitalWrite(RED_LED_PIN, HIGH);
    digitalWrite(GREEN_LED_PIN, LOW);
    digitalWrite(BUZZER_PIN, LOW);
  } else {
    digitalWrite(RED_LED_PIN, LOW);
    digitalWrite(GREEN_LED_PIN, HIGH);
    digitalWrite(BUZZER_PIN, LOW);
  }
}

void setup() {
  Serial.begin(115200);

  pinMode(TRIG_1, OUTPUT);
  pinMode(ECHO_1, INPUT);
  pinMode(TRIG_2, OUTPUT);
  pinMode(ECHO_2, INPUT);
  pinMode(IR_PIN, INPUT);
  pinMode(RED_LED_PIN, OUTPUT);
  pinMode(GREEN_LED_PIN, OUTPUT);
  pinMode(BUZZER_PIN, OUTPUT);

  WiFi.begin(WIFI_SSID, WIFI_PASS);
  Serial.print("Connecting to Wi-Fi");
  while (WiFi.status() != WL_CONNECTED) {
    delay(500);
    Serial.print(".");
  }
  Serial.println("\nWi-Fi Connected.");
}

void loop() {
  if (millis() - lastPostTime < POST_INTERVAL_MS) {
    delay(200);
    return;
  }
  lastPostTime = millis();

  float d1 = readUltrasonicCm(TRIG_1, ECHO_1);
  float d2 = readUltrasonicCm(TRIG_2, ECHO_2);
  int irObstacle = digitalRead(IR_PIN) == LOW ? 1 : 0;

  float validDist = -1.0;
  if (d1 > 0 && d2 > 0) {
    validDist = (d1 + d2) / 2.0f;
  } else if (d1 > 0) {
    validDist = d1;
  } else if (d2 > 0) {
    validDist = d2;
  }

  if (validDist < 0) {
    Serial.println("Sensor read failed. Skipping upload.");
    return;
  }

  float waterDepth = max(0.0f, MOUNTING_HEIGHT_CM - validDist);
  const char* severity = "GREEN";
  if (waterDepth >= RED_THRESHOLD_CM) {
    severity = "RED";
  } else if (waterDepth >= YELLOW_THRESHOLD_CM) {
    severity = "YELLOW";
  }

  updateIndicators(severity);

  if (WiFi.status() == WL_CONNECTED) {
    HTTPClient http;
    http.begin(API_ENDPOINT);
    http.addHeader("Content-Type", "application/json");
    http.addHeader("x-device-key", DEVICE_API_KEY);

    String payload = String("{\"road_id\":\"") + ROAD_A_UUID +
                     "\",\"water_depth\":" + String(waterDepth, 1) +
                     ",\"ir_obstacle_detected\":" + (irObstacle ? "true" : "false") +
                     ",\"severity\":\"" + severity + "\"}";

    int httpCode = http.POST(payload);
    Serial.printf("POST %s -> HTTP %d | Depth: %.1f cm | Severity: %s\n",
                  API_ENDPOINT, httpCode, waterDepth, severity);
    http.end();
  }
}
