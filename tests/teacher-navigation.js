import {teacherRoute} from '../js/shared/teacher-navigation.js';
// 좁은 화면(≤760px)은 하단 탭 바, 넓은 화면은 햄버거 드로어로 같은 교사 메뉴를 연다.
export async function teacherNavigate(page,value){
 const route=teacherRoute(value);
 if(route.tab==='수업도구')await page.locator('.teacher-header-actions').getByRole('button',{name:'수업도구',exact:true}).click();
 else if(await page.evaluate(()=>matchMedia('(max-width:760px)').matches))await page.locator(`.mobile-tabbar [data-mobile-tab="${route.tab}"]`).click();
 else{await page.locator('#navigation-toggle').click();await page.locator('#navigation-drawer .drawer-tabs').getByRole('button',{name:route.tab,exact:true}).click();}
 const section=route.recordsSection!=='전체 기록'?route.recordsSection:route.scheduleSection==='알림장'?'알림장':route.toolsSection==='자리'?'자리':'';
 if(section){await page.locator('.teacher-section-tabs').getByRole('button',{name:section,exact:true}).click();}
 if(route.scheduleManage)await page.evaluate(async hash=>await(await import('/js/app.js')).navigate(hash),route.hash);
 await page.locator('.deferred-screen').waitFor({state:'detached'});
}
