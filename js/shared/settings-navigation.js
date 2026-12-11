export const SETTINGS_CATEGORIES=['반 정보','학생 명단','학사·과목','화면·경제 단위','기록·점수·칭호','캐릭터','데이터 백업'];
export const SETTINGS_CATEGORY_ALIASES={
 '기본 정보':'반 정보','학급 기본':'반 정보','보고서':'반 정보',
 '교실화면':'화면·경제 단위','학생 화면':'화면·경제 단위','포인트 단위':'화면·경제 단위',
 '학사일정':'학사·과목','과목·전담':'학사·과목',
 '분야 종류':'기록·점수·칭호','학급 점수':'기록·점수·칭호','칭호 관리':'기록·점수·칭호',
 '아바타':'캐릭터'
};
export const isSettingsCategory=value=>SETTINGS_CATEGORIES.includes(value)||Object.hasOwn(SETTINGS_CATEGORY_ALIASES,value);
export const settingsCategoryFor=value=>SETTINGS_CATEGORIES.includes(value)?value:SETTINGS_CATEGORY_ALIASES[value]||SETTINGS_CATEGORIES[0];
