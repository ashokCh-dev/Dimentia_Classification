"""Generates the CogniCare Postman collection (run with Newman). Edit this file, then re-run it."""
import json

def req(name, method, path, body=None, tests=(), auth="token", prerequest=(), form=None):
    headers = [{"key": "Content-Type", "value": "application/json"}] if body is not None else []
    if auth == "token":
        headers.append({"key": "Authorization", "value": "Bearer {{token}}"})
    elif auth == "token2":
        headers.append({"key": "Authorization", "value": "Bearer {{token2}}"})
    elif auth == "bad":
        headers.append({"key": "Authorization", "value": "Bearer not.a.real.token"})
    r = {"method": method, "header": headers, "url": {"raw": "{{baseUrl}}" + path, "host": ["{{baseUrl}}"],
         "path": [p for p in path.split("?")[0].split("/") if p]}}
    if "?" in path:
        r["url"]["query"] = [{"key": k, "value": v} for k, v in (q.split("=") for q in path.split("?")[1].split("&"))]
    if body is not None:
        r["body"] = {"mode": "raw", "raw": json.dumps(body, indent=2)}
    if form is not None:
        r["body"] = {"mode": "urlencoded", "urlencoded": [{"key": k, "value": v} for k, v in form.items()]}
    events = [{"listen": "test", "script": {"type": "text/javascript", "exec": list(tests)}}]
    if prerequest:
        events.insert(0, {"listen": "prerequest", "script": {"type": "text/javascript", "exec": list(prerequest)}})
    return {"name": name, "event": events, "request": r}

def status(code):
    return f'pm.test("status is {code}", () => pm.response.to.have.status({code}));'

PATIENT = {"first_name": "Api", "last_name": "Patient", "date_of_birth": "1950-05-05T00:00:00", "gender": "Female"}
TEXT = ("The boy is standing on a stool that is tipping over while he takes cookies from the jar. "
        "His sister is reaching up for a cookie. The mother is drying dishes and the sink is overflowing.")

folders = [
  ("1. Health", [
    req("API-01 Root health check", "GET", "/", auth=None, tests=[status(200),
        'pm.test("reports running", () => pm.expect(pm.response.json().message).to.include("running"));',
        'pm.test("responds within 1 s", () => pm.expect(pm.response.responseTime).to.be.below(1000));']),
    req("API-02 Detailed health", "GET", "/health", auth=None, tests=[status(200),
        'const b = pm.response.json();',
        'pm.test("healthy", () => pm.expect(b.status).to.eql("healthy"));',
        'pm.test("NLP models loaded", () => pm.expect(b.services.nlp_models).to.eql("loaded"));']),
  ]),
  ("2. Authentication", [
    req("API-03 Register valid user", "POST", "/auth/register", auth=None,
        prerequest=['const u = "api" + Date.now();', 'pm.collectionVariables.set("username", u);',
                    'pm.collectionVariables.set("email", u + "@example.com");'],
        body={"username": "{{username}}", "email": "{{email}}", "full_name": "Api Tester", "password": "Passw0rd!"},
        tests=[status(201), 'const b = pm.response.json();',
               'pm.test("username echoed", () => pm.expect(b.username).to.eql(pm.collectionVariables.get("username")));',
               'pm.test("default role is doctor", () => pm.expect(b.role).to.eql("doctor"));',
               'pm.test("no password or hash in response", () => { pm.expect(b).to.not.have.property("password"); pm.expect(b).to.not.have.property("hashed_password"); });']),
    req("API-04 Register duplicate user", "POST", "/auth/register", auth=None,
        body={"username": "{{username}}", "email": "{{email}}", "full_name": "Api Tester", "password": "Passw0rd!"},
        tests=[status(400), 'pm.test("explains duplicate", () => pm.expect(pm.response.json().detail).to.include("already registered"));']),
    req("API-05 Register with short password", "POST", "/auth/register", auth=None,
        body={"username": "short{{$timestamp}}", "email": "short{{$timestamp}}@example.com", "full_name": "Api Tester", "password": "Ab1"},
        tests=[status(422)]),
    req("API-06 Register with invalid email", "POST", "/auth/register", auth=None,
        body={"username": "bademail{{$timestamp}}", "email": "not-an-email", "full_name": "Api Tester", "password": "Passw0rd!"},
        tests=[status(422)]),
    req("API-07 Login valid", "POST", "/auth/token", auth=None,
        form={"username": "{{username}}", "password": "Passw0rd!"},
        tests=[status(200), 'const b = pm.response.json();',
               'pm.test("bearer token returned", () => { pm.expect(b.token_type).to.eql("bearer"); pm.expect(b.access_token.split(".")).to.have.length(3); });',
               'pm.collectionVariables.set("token", b.access_token);']),
    req("API-08 Login wrong password", "POST", "/auth/token", auth=None,
        form={"username": "{{username}}", "password": "WrongPass9"},
        tests=[status(401), 'pm.test("generic message", () => pm.expect(pm.response.json().detail).to.eql("Incorrect username or password"));']),
    req("API-09 Profile with token", "GET", "/auth/me",
        tests=[status(200), 'pm.test("returns the logged-in user", () => pm.expect(pm.response.json().username).to.eql(pm.collectionVariables.get("username")));']),
    req("API-10 Profile without token", "GET", "/auth/me", auth=None, tests=[status(401)]),
    req("API-11 Profile with forged token", "GET", "/auth/me", auth="bad", tests=[status(401)]),
  ]),
  ("3. Patients", [
    req("API-12 Create patient", "POST", "/patients", body=PATIENT,
        tests=[status(201), 'const b = pm.response.json();',
               'pm.test("patient code generated", () => pm.expect(b.patient_id).to.match(/^P\\d{3,}$/));',
               'pm.test("fields stored", () => { pm.expect(b.first_name).to.eql("Api"); pm.expect(b.gender).to.eql("Female"); });',
               'pm.collectionVariables.set("patientId", b.patient_id);']),
    req("API-13 Create patient with missing fields", "POST", "/patients", body={"first_name": "OnlyFirst"},
        tests=[status(422), 'pm.test("lists missing fields", () => pm.expect(JSON.stringify(pm.response.json().detail)).to.include("last_name"));']),
    req("API-14 Create patient without token", "POST", "/patients", body=PATIENT, auth=None, tests=[status(401)]),
    req("API-15 List my patients", "GET", "/patients",
        tests=[status(200), 'pm.test("contains the new patient", () => pm.expect(pm.response.json().map(p => p.patient_id)).to.include(pm.collectionVariables.get("patientId")));']),
    req("API-16 Get patient by ID", "GET", "/patients/{{patientId}}",
        tests=[status(200), 'pm.test("right patient", () => pm.expect(pm.response.json().patient_id).to.eql(pm.collectionVariables.get("patientId")));']),
    req("API-17 Get unknown patient", "GET", "/patients/P99999", tests=[status(404)]),
    req("API-18 Update patient", "PUT", "/patients/{{patientId}}", body={**PATIENT, "last_name": "Updated", "phone": "080-1234-5678"},
        tests=[status(200), 'const b = pm.response.json();',
               'pm.test("change saved", () => { pm.expect(b.last_name).to.eql("Updated"); pm.expect(b.phone).to.eql("080-1234-5678"); });',
               'pm.test("updated_at moved forward", () => pm.expect(new Date(b.updated_at) > new Date(b.created_at)).to.be.true);']),
    req("API-19 Update unknown patient", "PUT", "/patients/P99999", body=PATIENT, tests=[status(404)]),
  ]),
  ("4. Speech analysis (NLP)", [
    req("API-20 Demo analysis", "POST", "/nlp/demo", auth=None, body={"text": TEXT},
        tests=[status(200), 'const b = pm.response.json();',
               'pm.test("prediction is 0 or 1", () => pm.expect([0, 1]).to.include(b.prediction));',
               'pm.test("probabilities add up to 1", () => pm.expect(b.control_probability + b.alzheimer_probability).to.be.closeTo(1, 0.001));',
               'pm.test("risk level is Low/Medium/High", () => pm.expect(["Low", "Medium", "High"]).to.include(b.risk_level));',
               'pm.test("word count measured", () => pm.expect(b.linguistic_features.word_count).to.be.above(20));']),
    req("API-21 Demo analysis with too-short text", "POST", "/nlp/demo", auth=None, body={"text": "short"}, tests=[status(422)]),
    req("API-22 Analysis saved to patient", "POST", "/nlp/analyze", body={"text": TEXT, "patient_id": "{{patientId}}"},
        tests=[status(200), 'const b = pm.response.json();',
               'pm.test("analysis id generated", () => pm.expect(b.analysis_id).to.match(/^NLP\\d{3,}$/));',
               'pm.collectionVariables.set("analysisId", b.analysis_id);']),
    req("API-23 Analysis for unknown patient", "POST", "/nlp/analyze", body={"text": TEXT, "patient_id": "P99999"}, tests=[status(404)]),
    req("API-24 Analysis without token", "POST", "/nlp/analyze", auth=None, body={"text": TEXT}, tests=[status(401)]),
    req("API-25 Patient analysis history", "GET", "/nlp/analyses/{{patientId}}",
        tests=[status(200), 'pm.test("contains the saved analysis", () => pm.expect(pm.response.json().map(a => a.analysis_id)).to.include(pm.collectionVariables.get("analysisId")));']),
  ]),
  ("5. Assessments & progress", [
    req("API-26 Save completed assessment", "POST", "/assessments",
        body={"patient_id": "{{patientId}}", "assessment_type": "memory", "status": "completed",
              "immediate_recall_score": 6, "delayed_recall_score": 4, "total_score": 50},
        tests=[status(201), 'const b = pm.response.json();',
               'pm.test("assessment id generated", () => pm.expect(b.assessment_id).to.match(/^A\\d{3,}$/));',
               'pm.test("scores stored", () => pm.expect(b.delayed_recall_score).to.eql(4));',
               'pm.test("completed assessment has a completion time", () => pm.expect(b.completed_at).to.not.be.null);']),
    req("API-27 List patient assessments", "GET", "/assessments/{{patientId}}",
        tests=[status(200), 'pm.test("one assessment", () => pm.expect(pm.response.json()).to.have.length(1));']),
    req("API-28 Filter assessments by type", "GET", "/assessments/{{patientId}}?assessment_type=stroop",
        tests=[status(200), 'pm.test("no stroop assessments", () => pm.expect(pm.response.json()).to.have.length(0));']),
    req("API-29 Assessment for unknown patient", "POST", "/assessments", body={"patient_id": "P99999", "assessment_type": "memory"},
        tests=[status(404)]),
    req("API-30 Patient progress", "GET", "/progress/{{patientId}}",
        tests=[status(200), 'const b = pm.response.json();',
               'pm.test("counts assessments and analyses", () => { pm.expect(b.assessment_count).to.eql(1); pm.expect(b.nlp_analysis_count).to.eql(1); });',
               'pm.test("timeline entries have dates", () => pm.expect(b.assessment_timeline[0].date).to.not.be.null);']),
    req("API-31 Progress for unknown patient", "GET", "/progress/P99999", tests=[status(404)]),
  ]),
  ("6. Access control between doctors", [
    req("API-32 Register second doctor", "POST", "/auth/register", auth=None,
        prerequest=['pm.collectionVariables.set("username2", "api2" + Date.now());'],
        body={"username": "{{username2}}", "email": "{{username2}}@example.com", "full_name": "Second Doctor", "password": "Passw0rd!"},
        tests=[status(201)]),
    req("API-33 Login second doctor", "POST", "/auth/token", auth=None,
        form={"username": "{{username2}}", "password": "Passw0rd!"},
        tests=[status(200), 'pm.collectionVariables.set("token2", pm.response.json().access_token);']),
    req("API-34 Second doctor cannot read first doctor's patient", "GET", "/patients/{{patientId}}", auth="token2", tests=[status(404)]),
    req("API-35 Second doctor cannot see first doctor's progress", "GET", "/progress/{{patientId}}", auth="token2", tests=[status(404)]),
    req("API-36 Second doctor's patient list is empty", "GET", "/patients", auth="token2",
        tests=[status(200), 'pm.test("empty list", () => pm.expect(pm.response.json()).to.have.length(0));']),
  ]),
]

collection = {
    "info": {"name": "CogniCare API", "description": "Functional API tests for the CogniCare FastAPI backend.",
             "schema": "https://schema.getpostman.com/json/collection/v2.1.0/collection.json"},
    "item": [{"name": n, "item": items} for n, items in folders],
    "variable": [{"key": "baseUrl", "value": "http://localhost:8000"}] +
                [{"key": k, "value": ""} for k in ("username", "email", "token", "patientId", "analysisId", "username2", "token2")],
}
out = "../../backend/tests/CogniCare_API.postman_collection.json"
json.dump(collection, open(out, "w"), indent=2)
print("wrote", out, "with", sum(len(i) for _, i in folders), "requests")
