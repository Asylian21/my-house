import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, resolve } from 'node:path';

test('scene weather parser accepts legacy slots and rejects corrupt data before mutation', () => {
  // Compile the actual parser with a small stand-in for the three read-only
  // JSON methods. A string field is numerically coercible, as in Unreal.
  const file = resolve(import.meta.dirname,'../unreal/BreziTwin/Source/BreziTwin/BreziHomeScenes.cpp');
  const cpp = readFileSync(file,'utf8');
  const start = cpp.indexOf('namespace BreziHomeScenes');
  const end = cpp.indexOf('FString Folder()',start);
  assert(start>=0 && end>start);
  const program = `
#include <cassert>
#include <cmath>
#include <map>
#include <string>
using int32 = int;
#define TEXT(S) S
enum class EJson { Number, String };
struct FJsonObject {
  std::map<std::string,double> values;
  std::string quoted;
  bool HasField(const std::string& k) const { return values.count(k); }
  template<EJson Kind> bool HasTypedField(const std::string& k) const {
    return Kind==EJson::Number && HasField(k) && k!=quoted;
  }
  bool TryGetNumberField(const std::string& k,double& v) const {
    if (!HasField(k)) return false;
    v=values.at(k);
    return true;
  }
};
${cpp.slice(start,end)}
}
int main() {
  using namespace BreziHomeScenes;
  FJsonObject obj;
  auto reject = [&] {
    FWeather w{4,.125f};
    assert(!ReadWeather(obj,w));
    assert(w.Mode==4 && w.Strength==.125f);
  };
  reject();
  obj.values["version"]=1.;
  FWeather w{5,1.f};
  assert(ReadWeather(obj,w) && w.Mode==0 && w.Strength==.65f);
  obj.values["weatherMode"]=0.;
  reject();
  obj.values["version"]=2.;
  reject();
  obj.values["weatherStrength"]=.375;
  obj.values.erase("weatherMode");
  reject();
  for (int i=0;i<6;i++) for (double strength:{0.,.375,1.}) {
    obj.values["weatherMode"]=i;
    obj.values["weatherStrength"]=strength;
    assert(ReadWeather(obj,w) && w.Mode==i && w.Strength==strength);
  }
  for (double v:{-1.,2.5,6.,1e80,double(NAN),double(INFINITY)}) {
    obj.values["weatherMode"]=v;
    reject();
  }
  obj.values["weatherMode"]=2.;
  for (double v:{-.0001,1.00001,double(NAN),double(INFINITY)}) {
    obj.values["weatherStrength"]=v;
    reject();
  }
  obj.values["weatherStrength"]=.5;
  for (const char* field:{"version","weatherMode","weatherStrength"}) {
    obj.quoted=field;
    reject();
  }
  obj.quoted.clear();
  obj.values["version"]=3.;
  reject();
}`;
  const temp=mkdtempSync(resolve(tmpdir(),'dom-scene-test-'));
  try {
    const binary=resolve(temp,'scenes');
    execFileSync('c++',['-std=c++17','-Wall','-Wextra','-Werror','-O2','-x','c++','-','-o',binary],
      {input:program,timeout:30000});
    execFileSync(binary,[],{timeout:5000});
  } finally { rmSync(temp,{recursive:true,force:true}); }
});

// Point at a fresh isolated -BreziHomeQA report to verify the persisted file
// and the four native getter samples independently of the in-game checks.
const reportPath=process.env.BREZI_HOME_QA;
test('native weather round trip matches the serialized named scene', {skip:!reportPath}, () => {
  const read=file=>JSON.parse(readFileSync(file,'utf8'));
  const report=read(reportPath);
  assert.equal(report.passed,true);
  assert.deepEqual(report.failures,[]);
  const folder=resolve(dirname(reportPath),'DomScenes');
  const slots=readdirSync(folder).filter(n=>n.endsWith('.json')).map(n=>read(resolve(folder,n)));
  const records=slots.filter(r=>r.name==='Dom · overenie 1');
  assert.equal(records.length,1);
  const [slot]=records;
  assert.equal(slot.version,2);
  assert.equal(slot.design,'C/B/B');
  assert.equal(slot.weatherMode,2);
  assert.equal(slot.weatherStrength,.375);
  for (const step of ['saved','loaded']) {
    assert.deepEqual(report.weatherRoundTrip[step],{mode:slot.weatherMode,strength:slot.weatherStrength});
  }
  for (const step of ['reset','final']) {
    assert.equal(report.weatherRoundTrip[step].mode,0);
    assert(Math.abs(report.weatherRoundTrip[step].strength-.65)<1e-6);
  }
});
