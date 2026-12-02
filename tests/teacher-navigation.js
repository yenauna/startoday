import {teacherRoute} from '../js/shared/teacher-navigation.js';
// 교사 주 메뉴는 3단계다: 1100px 이상은 상단바 인라인 메뉴, 761~1099px은 햄버거 드로어,
// 760px 이하는 하단 탭 바.
export const teacherMenuMode=async page=>page.evaluate(()=>matchMedia('(max-width:760px)').matches?'mobile':matchMedia('(min-width:1100px)').matches?'inline':'drawer');
export async function openTeacherMenu(page){
 const mode=await teacherMenuMode(page);
 if(mode==='mobile')return '.mobile-tabbar';
 if(mode==='inline')return '#header-menu';
 await page.locator('#navigation-toggle').click();
 return '#navigation-drawer';
}
export async function teacherNavigate(page,value){
 const route=teacherRoute(value);
 if(route.tab==='수업도구')await page.locator('.teacher-header-actions').getByRole('button',{name:'수업도구',exact:true}).click();
 else if(await teacherMenuMode(page)==='mobile')await page.locator(`.mobile-tabbar [data-mobile-tab="${route.tab}"]`).click();
 else if(await teacherMenuMode(page)==='inline')await page.locator(`#header-menu [data-header-tab="${route.tab}"]`).click();
 else{await page.locator('#navigation-toggle').click();await page.locator('#navigation-drawer .drawer-tabs').getByRole('button',{name:route.tab,exact:true}).click();}
 const section=route.recordsSection!=='전체 기록'?route.recordsSection:route.scheduleSection==='알림장'?'알림장':route.toolsSection==='자리'?'자리':'';
 if(section){await page.locator('.teacher-section-tabs').getByRole('button',{name:section,exact:true}).click();}
 if(route.scheduleManage)await page.evaluate(async hash=>await(await import('/js/app.js')).navigate(hash),route.hash);
 await page.locator('.deferred-screen').waitFor({state:'detached'});
}
