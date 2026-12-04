import {test} from 'node:test';
import assert from 'node:assert/strict';
import {soundLightLevel, soundLightThreshold, soundLightSignal, smoothSoundLevel, SOUND_LIGHT_TEXTS, SOUND_LIGHT_LAMPS} from '../js/shared/tools-core.js';
test('마이크 음량은 0~100으로 고르게 펴지고 조용한 값은 0이다', () => {
  assert.equal(soundLightLevel(0), 0);
  assert.equal(soundLightLevel(undefined), 0);
  assert.equal(soundLightLevel(NaN), 0);
  assert.equal(soundLightLevel(1), 100);
  const steps = [0.0003, 0.001, 0.003, 0.01, 0.03, 0.1, 0.3].map(soundLightLevel);
  assert.deepEqual([...steps].sort((a, b) => a - b), steps, '입력이 커지면 음량도 커진다');
  assert.ok(steps.every(value => value >= 0 && value <= 100));
  assert.ok(steps.at(-1) > steps[0] + 20);
});
test('기준 민감도는 1~10에서만 움직이고 높을수록 기준이 낮아진다', () => {
  assert.equal(soundLightThreshold(1), 65);
  assert.equal(soundLightThreshold(5), 45);
  assert.equal(soundLightThreshold(10), 20);
  assert.equal(soundLightThreshold(0), 65, '범위 밖 값은 1단계로 본다');
  assert.equal(soundLightThreshold(99), 20, '범위 밖 값은 10단계로 본다');
  assert.equal(soundLightThreshold(undefined), 45);
});
test('소음 버전은 조용할 때 초록, 기준 초과에 노랑, 크게 초과에 빨강이다', () => {
  assert.deepEqual([0, 44, 45, 66, 67, 100].map(level => soundLightSignal('noise', level, 5).index), [0, 0, 1, 1, 2, 2]);
  assert.equal(soundLightSignal('noise', 0, 5).text, '조용해요');
  assert.equal(soundLightSignal('noise', 50, 5).text, '조금 커요');
  assert.equal(soundLightSignal('noise', 90, 5).text, '목소리를 낮춰 주세요');
});
test('발표 버전은 크게 들리면 초록, 중간이면 노랑, 작으면 빨강이다', () => {
  assert.deepEqual([0, 22, 23, 44, 45, 100].map(level => soundLightSignal('speak', level, 5).index), [2, 2, 1, 1, 0, 0]);
  assert.equal(soundLightSignal('speak', 100, 5).text, '잘 들려요!');
  assert.equal(soundLightSignal('speak', 30, 5).text, '조금 더 크게!');
  assert.equal(soundLightSignal('speak', 5, 5).text, '목소리가 작아요');
});
test('신호는 모드·음량·기준을 함께 돌려주고 램프 이름과 문구가 단계에 맞는다', () => {
  const signal = soundLightSignal('speak', 60, 5);
  assert.deepEqual(Object.keys(signal).sort(), ['index', 'lamp', 'level', 'mode', 'text', 'threshold']);
  assert.equal(signal.mode, 'speak');
  assert.equal(signal.level, 60);
  assert.equal(signal.threshold, 45);
  assert.equal(signal.index, 0);
  assert.equal(signal.lamp, 'green');
  assert.equal(signal.text, SOUND_LIGHT_TEXTS.speak[0]);
  assert.deepEqual(SOUND_LIGHT_LAMPS, ['green', 'yellow', 'red']);
  assert.equal(soundLightSignal('알 수 없음', 10, 5).mode, 'noise', '모르는 모드는 소음 버전으로 본다');
  assert.equal(soundLightSignal('noise', 250, 5).level, 100, '음량은 0~100으로 자른다');
});
test('음량은 표본마다 튀지 않고 새 값을 조금씩 따라간다', () => {
  assert.equal(smoothSoundLevel(0, 100), 25);
  assert.equal(smoothSoundLevel(50, 50), 50);
  assert.equal(smoothSoundLevel(undefined, 40), 10);
  assert.equal(smoothSoundLevel(0, 40, 1), 40);
});
