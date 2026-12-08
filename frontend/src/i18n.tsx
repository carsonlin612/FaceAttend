import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react'
import type { ReactNode } from 'react'
import dayjs from 'dayjs'
import 'dayjs/locale/zh-cn'

export type Lang = 'zh' | 'en'

const STORAGE_KEY = 'faceattend_lang'

const EN: Record<string, string> = {
  // ---------- common / navigation ----------
  '数据仪表盘': 'Dashboard',
  '考勤记录': 'Attendance',
  '员工管理': 'Employees',
  '人脸打卡': 'Face Check-in',
  '我的考勤': 'My Attendance',
  '识别日志': 'Recognition Logs',
  '模型评估': 'Model Evaluation',
  '系统设置': 'Settings',
  '维护员工档案、部门归属与人脸底库': 'Manage employee profiles, departments, and face enrollment',
  '查询、补录并导出考勤数据': 'Search, adjust, and export attendance data',
  '智能打卡台': 'Smart Kiosk',
  '实时人脸识别 · 眨眼活体检测 · 自动签到签退': 'Real-time face recognition · blink liveness · automatic check-in/out',
  '每一次识别尝试都有迹可循': 'Every recognition attempt is auditable',
  'SFace 与 dlib 的离线基准对比': 'Offline benchmark: SFace vs dlib',
  '工作时间、识别阈值与活体策略': 'Work hours, match thresholds, and liveness policy',
  '查看个人出勤记录与异常情况': 'View your attendance records and exceptions',
  '今日出勤概况与最近动态': "Today's attendance overview and recent activity",
  '企业人脸考勤平台': 'Face Attendance Platform',
  '工作空间': 'Workspace',
  '识别引擎在线': 'Recognition engine online',
  '{count} 张人脸底库': '{count} face embeddings',
  '正在连接识别服务…': 'Connecting to recognition service…',
  '系统管理员': 'Administrator',
  '员工账号': 'Employee',
  '退出登录': 'Sign out',
  '修改密码': 'Change password',
  '密码已修改，下次登录请使用新密码': 'Password changed. Use the new password on your next sign-in.',
  '修改登录密码': 'Change Sign-in Password',
  '确认修改': 'Save',
  '取消': 'Cancel',
  '当前密码': 'Current password',
  '请输入当前密码': 'Please enter your current password',
  '新密码': 'New password',
  '请输入新密码': 'Please enter a new password',
  '密码至少 6 位': 'Password must be at least 6 characters',
  '至少 6 位字符': 'At least 6 characters',
  '确认新密码': 'Confirm new password',
  '请再次输入新密码': 'Please enter the new password again',
  '两次输入的密码不一致': 'The passwords do not match',
  '再次输入新密码': 'Enter the new password again',
  '实时打卡': 'Live Check-in',
  '账号菜单': 'Account menu',
  '切换语言': 'Switch language',

  // ---------- login ----------
  '组织与员工': 'Organization & Employees',
  '部门、员工档案与账号权限': 'Departments, employee profiles, and account permissions',
  '人脸考勤': 'Face Attendance',
  '实时识别、活体检测与签到签退': 'Live recognition, liveness detection, and check-in/out',
  '审计与报表': 'Audit & Reports',
  '识别日志、考勤统计与数据导出': 'Recognition logs, attendance stats, and data export',
  '欢迎回来，{name}': 'Welcome back, {name}',
  '登录失败，请检查账号和密码': 'Sign-in failed. Please check your username and password.',
  '企业考勤': 'Enterprise Attendance',
  '管理平台': 'Management Platform',
  '面向组织与员工的人脸考勤管理，覆盖人脸底库、实时打卡、考勤统计与识别审计。':
    'Face-based attendance for organizations and employees, covering face enrollment, live check-in, attendance analytics, and recognition auditing.',
  '管理控制台': 'Admin Console',
  '账号登录': 'Sign In',
  '请输入企业账号与密码。': 'Enter your corporate account and password.',
  '账号': 'Username',
  '请输入账号': 'Please enter your username',
  '请输入企业账号': 'Enter your corporate account',
  '密码': 'Password',
  '请输入密码': 'Please enter your password',
  '请输入登录密码': 'Enter your password',
  '登录': 'Sign in',
  '演示环境': 'Demo Environment',
  '点击填充账号': 'Click to fill credentials',
  '管理员': 'Admin',
  '员工': 'Employee',
  '密码经 Argon2 哈希存储 · 会话使用 JWT 鉴权':
    'Passwords hashed with Argon2 · Sessions secured with JWT',
  '© 2026 FaceAttend. 保留所有权利。': '© 2026 FaceAttend. All rights reserved.',

  // ---------- loaders / errors ----------
  '正在验证登录状态…': 'Verifying sign-in status…',
  '正在加载页面…': 'Loading page…',
  '正在加载数据…': 'Loading data…',
  '操作失败，请稍后重试': 'Operation failed. Please try again later.',
  '操作失败': 'Operation failed',
  '请求超时，请检查服务是否运行': 'Request timed out. Check whether the service is running.',
  '无法连接后端服务，请确认 API 已启动': 'Cannot reach the backend. Confirm the API is running.',

  // ---------- dashboard ----------
  '仪表盘数据加载失败': 'Failed to load dashboard data',
  '重试': 'Retry',
  '出勤人数': 'Present',
  '迟到人数': 'Late',
  '在职员工': 'Active employees',
  '部门': 'Department',
  '签到时间': 'Check-in',
  '未签到': 'Not checked in',
  '状态': 'Status',
  '今日出勤概览': "Today's Attendance Overview",
  '数据实时更新': 'Live data',
  '刷新数据': 'Refresh',
  '人': 'people',
  '已录入人脸底库的员工': 'Employees with enrolled face data',
  '今日已签到': 'Checked in today',
  '出勤率 {rate}%': 'Attendance rate {rate}%',
  '超过上班时间 + 宽限': 'Past work start plus grace period',
  '尚未打卡': 'Not checked in',
  '今日异常尝试 {count} 次': '{count} failed attempts today',
  '近 7 日出勤趋势': 'Attendance Trend (Last 7 Days)',
  '每日签到人数与迟到人数对比': 'Daily check-ins vs late arrivals',
  '数据来自打卡流水': 'Based on check-in records',
  '部门人员分布': 'Department Distribution',
  '按在职员工统计': 'Active employees by department',
  '最近考勤动态': 'Recent Attendance',
  '最新签到与签退记录': 'Latest check-in and check-out records',
  '{count} 条': '{count} records',
  '暂无考勤记录': 'No attendance records',
  '最近的人脸识别尝试': 'Latest face recognition attempts',
  '暂无识别记录': 'No recognition records',
  '未知人员': 'Unknown',
  '条': 'records',

  // ---------- attendance ----------
  '刷脸打卡': 'Face check-in',
  '人工补录': 'Manual entry',
  '历史导入': 'Imported',
  '演示数据': 'Demo data',
  '考勤记录加载失败': 'Failed to load attendance records',
  '员工列表加载失败': 'Failed to load employees',
  '考勤补录成功': 'Attendance added',
  '补录失败': 'Failed to add attendance',
  '考勤记录已更新': 'Attendance record updated',
  '更新失败': 'Update failed',
  '考勤记录已删除': 'Attendance record deleted',
  '删除失败': 'Delete failed',
  '已导出 {fmt} 文件': '{fmt} file exported',
  '日期': 'Date',
  '签到': 'Check-in',
  '签退': 'Check-out',
  '识别置信度': 'Confidence',
  '活体': 'Liveness',
  '活体检测通过': 'Liveness passed',
  '未进行活体检测': 'Liveness not performed',
  '来源': 'Source',
  '操作': 'Actions',
  '编辑': 'Edit',
  '删除这条考勤记录？': 'Delete this attendance record?',
  '删除后不可恢复，仅用于纠正误录数据。':
    'This cannot be undone. Use it only to correct erroneous entries.',
  '删除': 'Delete',
  '今日应到': 'Expected today',
  '已签到': 'Checked in',
  '迟到': 'Late',
  '全部部门': 'All departments',
  '全部状态': 'All statuses',
  '正常': 'Present',
  '早退': 'Early leave',
  '迟到且早退': 'Late & early leave',
  '缺勤': 'Absent',
  '搜索姓名 / 工号': 'Search name / employee no.',
  '刷新': 'Refresh',
  '补录考勤': 'Add Attendance',
  '导出 Excel (.xlsx)': 'Export Excel (.xlsx)',
  '导出 CSV (.csv)': 'Export CSV (.csv)',
  '导出报表': 'Export',
  '考勤明细': 'Attendance Details',
  '共 {count} 条记录 · 默认展示近 30 天':
    '{count} records · last 30 days by default',
  '当前筛选条件下没有考勤记录': 'No attendance records match the current filters',
  '共 {count} 条': '{count} records',
  '保存补录': 'Save',
  '人工补录的记录会标记来源为「人工补录」，并自动计算迟到 / 早退状态。':
    'Manual entries are marked as "Manual entry" and late/early-leave status is calculated automatically.',
  '请选择员工': 'Please select an employee',
  '搜索并选择员工': 'Search and select an employee',
  '考勤日期': 'Attendance date',
  '请选择日期': 'Please select a date',
  '备注': 'Note',
  '例如：忘记打卡，经主管确认补录': 'e.g. Forgot to check in; approved by supervisor',
  '编辑考勤 · {name}': 'Edit Attendance · {name}',
  '编辑考勤': 'Edit Attendance',
  '保存修改': 'Save Changes',

  // ---------- employees ----------
  '在职': 'Active',
  '已停用': 'Disabled',
  '员工信息已更新': 'Employee updated',
  '员工创建成功，请继续录入人脸': 'Employee created. Continue by enrolling faces.',
  '保存失败': 'Save failed',
  '人脸底库加载失败': 'Failed to load face enrollment',
  '请先选择照片': 'Please select photos first',
  '成功录入 {count} 张人脸': '{count} face photos enrolled',
  '本次没有新增可用人脸，请查看失败原因':
    'No usable faces were added. Check the failure reasons.',
  '人脸录入失败': 'Face enrollment failed',
  '人脸照片已删除': 'Face photo deleted',
  '启用该员工？': 'Enable this employee?',
  '停用该员工？': 'Disable this employee?',
  '{name} 将重新参与人脸识别打卡。': '{name} will be able to check in by face again.',
  '{name} 将无法继续刷脸打卡，历史考勤记录会保留。':
    '{name} will no longer be able to check in by face. Attendance history is retained.',
  '启用': 'Enable',
  '停用': 'Disable',
  '员工已启用': 'Employee enabled',
  '员工已停用': 'Employee disabled',
  '部门已更新': 'Department updated',
  '部门已创建': 'Department created',
  '部门保存失败': 'Failed to save department',
  '部门已删除': 'Department deleted',
  '未分配': 'Unassigned',
  '职位': 'Position',
  '联系方式': 'Contact',
  '人脸底库': 'Face Enrollment',
  '未录入': 'Not enrolled',
  '{count} 张': '{count} photos',
  '入职日期': 'Hire date',
  '查看档案 / 人脸底库': 'View profile / face enrollment',
  '编辑资料': 'Edit profile',
  '停用员工': 'Disable employee',
  '启用员工': 'Enable employee',
  '员工档案': 'Employee Profile',
  '共 {total} 名员工 · 人脸底库建议每人不少于 {min} 张':
    '{total} employees · at least {min} face photos per person recommended',
  '部门管理': 'Departments',
  '新增员工': 'Add Employee',
  '没有找到员工': 'No employees found',
  '共 {count} 名员工': '{count} employees',
  '编辑员工资料': 'Edit Employee',
  '创建员工': 'Create Employee',
  '工号': 'Employee No.',
  '请输入工号': 'Please enter the employee number',
  '姓名': 'Name',
  '请输入姓名': 'Please enter the name',
  '员工真实姓名': 'Full legal name',
  '所属部门': 'Department',
  '选择部门': 'Select a department',
  '例如 Java 后端工程师': 'e.g. Java Backend Engineer',
  '邮箱': 'Email',
  '邮箱格式不正确': 'Invalid email format',
  '手机号': 'Phone',
  '可选': 'Optional',
  '建议补充至 {count} 张以上': 'Add more photos (recommended: {count}+)',
  '底库充足': 'Enrollment sufficient',
  '手机': 'Phone',
  '创建时间': 'Created',
  '已录入 {count} 张 · 系统会从每张照片提取 128 维特征向量':
    '{count} enrolled · each photo yields a 128-d embedding',
  '拖拽或点击上传人脸照片': 'Drag or click to upload face photos',
  '建议 5–10 张正脸照，光照均匀、无口罩墨镜遮挡；支持 JPG / PNG':
    '5–10 frontal photos recommended, evenly lit and without masks or sunglasses; JPG / PNG supported',
  '已选择 {count} 张照片': '{count} photos selected',
  '尚未选择照片': 'No photos selected',
  '开始录入': 'Enroll',
  '本次成功 {saved} 张，失败 {failed} 张，当前底库共 {count} 张':
    '{saved} enrolled, {failed} failed; {count} photos in total',
  '正在加载人脸底库…': 'Loading face enrollment…',
  '还没有录入人脸照片': 'No face photos enrolled yet',
  '删除这张人脸照片？': 'Delete this face photo?',
  '质量 {value}': 'Quality {value}',
  '提示': 'Tip',
  '录入照片越多、角度越丰富，实际打卡时的识别鲁棒性越好。重复照片会被自动跳过。':
    'More photos and varied angles improve recognition robustness. Duplicate photos are skipped automatically.',
  '部门名称': 'Department name',
  '请输入部门名称': 'Please enter the department name',
  '例如 技术部': 'e.g. Engineering',
  '部门编码': 'Department code',
  '请输入编码': 'Please enter a code',
  '描述': 'Description',
  '添加部门': 'Add Department',
  '取消编辑': 'Cancel Editing',
  '{code} · {count} 名员工': '{code} · {count} employees',
  '删除该部门？': 'Delete this department?',
  '仅当部门下没有员工时才能删除。':
    'A department can only be deleted when it has no employees.',

  // ---------- recognition logs ----------
  '识别成功': 'Success',
  '重复打卡': 'Duplicate',
  '活体拦截': 'Spoof blocked',
  '活体未通过': 'Liveness failed',
  '识别异常': 'Error',
  '识别日志加载失败': 'Failed to load recognition logs',
  '时间': 'Time',
  '识别对象': 'Recognized Person',
  '识别结果': 'Result',
  '置信度': 'Confidence',
  '特征距离': 'Feature Distance',
  '活体检测': 'Liveness',
  '眨眼活体检测通过': 'Blink liveness passed',
  '通过': 'Passed',
  '未通过': 'Failed',
  '来源 IP': 'Source IP',
  '识别审计日志': 'Recognition Audit Log',
  '共 {count} 条记录 · 包含成功、陌生人、重复与活体拦截事件':
    '{count} records · includes success, unknown, duplicate, and spoof events',
  '刷新日志': 'Refresh',
  '全部结果': 'All results',
  '日志仅管理员可见': 'Visible to administrators only',
  '暂无识别日志': 'No recognition logs',

  // ---------- my attendance ----------
  '个人考勤加载失败': 'Failed to load your attendance',
  '签退时间': 'Check-out',
  '考勤状态': 'Status',
  '员工自助中心': 'Employee Self-Service',
  '你好，{name}': 'Hello, {name}',
  '{date}，今天也要准时打卡。': '{date}. Remember to check in on time today.',
  '去刷脸打卡': 'Check In with Face',
  '近 30 天出勤': 'Attendance (Last 30 Days)',
  '天': 'days',
  '已有考勤记录的工作日': 'Workdays with attendance records',
  '迟到次数': 'Late Arrivals',
  '次': 'times',
  '超过上班时间与宽限': 'Past work start plus grace',
  '平均签到时间': 'Average Check-in',
  '不含未签到日期': 'Excludes days without check-in',
  '未签退': 'Missing Check-out',
  '记得下班也要刷脸': 'Remember to check out too',
  '我的考勤记录': 'My Attendance Records',
  '最近 30 条 · 签到与签退时间均来自刷脸记录':
    'Latest 30 records · times come from face check-ins',
  '还没有考勤记录': 'No attendance records yet',

  // ---------- settings ----------
  '系统设置加载失败': 'Failed to load settings',
  '系统设置已保存，新规则立即生效': 'Settings saved. New rules take effect immediately.',
  '设置保存失败': 'Failed to save settings',
  '运行参数': 'Runtime Settings',
  '修改后立即生效，影响后续所有打卡与识别请求':
    'Changes take effect immediately for all subsequent check-ins and recognition requests',
  '恢复已保存': 'Restore Saved',
  '企业信息': 'Company Information',
  '用于打卡台与报表展示': 'Used on the kiosk and in reports',
  '公司名称': 'Company name',
  '请输入公司名称': 'Please enter the company name',
  'FaceAttend 科技有限公司': 'FaceAttend Technology Ltd.',
  '工作时间与打卡规则': 'Work Hours & Check-in Rules',
  '决定迟到、早退与重复打卡的判定': 'Defines late, early-leave, and duplicate check-ins',
  '上班时间': 'Work start',
  '请选择上班时间': 'Please select the work start time',
  '下班时间': 'Work end',
  '请选择下班时间': 'Please select the work end time',
  '迟到宽限': 'Late grace',
  '分钟': 'min',
  '早退宽限': 'Early-leave grace',
  '重复打卡抑制窗口': 'Duplicate check-in window',
  '同一员工在该时间窗口内重复刷脸，会被标记为重复打卡而不重复写入':
    'Repeated scans by the same employee within this window are marked as duplicates and not written again',
  '人脸识别参数': 'Face Recognition Parameters',
  'SFace 为生产引擎，dlib 作为对比与兜底':
    'SFace is the primary engine; dlib serves as a baseline and fallback',
  'SFace 匹配阈值': 'SFace match threshold',
  '余弦相似度高于该值判定为同一人。推荐 0.363；调高更严格，调低更宽松。':
    'Cosine similarity above this value is treated as the same person. Recommended: 0.363. Higher is stricter; lower is looser.',
  'dlib 匹配阈值': 'dlib match threshold',
  '人脸录入最低张数': 'Minimum enrollment photos',
  '仅作为录入完成度的提示参考，不会阻止少量照片的录入':
    'Used only as an enrollment completeness hint; it does not block smaller enrollments',
  '张': 'photos',
  '阈值调整建议': 'Threshold Tuning Advice',
  '优先保持默认值。若现场误识率高，可将 SFace 阈值上调至 0.40~0.45；若本人频繁识别失败，可下调至 0.32 左右并补充底库照片。':
    'Keep the defaults first. If false matches are frequent, raise the SFace threshold to 0.40–0.45; if the same person is often rejected, lower it to around 0.32 and add more enrollment photos.',
  '通过眨眼动作拦截照片与屏幕翻拍':
    'Blocks photos and screen replays by requiring a blink',
  '打卡时要求眨眼活体检测': 'Require blink liveness for check-in',
  '关闭后，人脸匹配成功即可打卡，仅建议在演示或调试环境关闭':
    'When disabled, a face match alone is enough to check in. Only disable it for demos or debugging.',
  '开启': 'On',
  '关闭': 'Off',
  '活体算法': 'Liveness algorithm',
  'EAR 眨眼序列': 'EAR blink sequence',
  '关键点': 'Landmarks',
  'dlib 68 点': 'dlib 68 points',
  '稳定匹配': 'Stable match',
  '连续 3 帧': '3 consecutive frames',
  '保存后立即影响新产生的打卡记录，不会重算历史数据。':
    'Changes affect new check-in records immediately; historical data is not recalculated.',
  '重置修改': 'Reset',
  '保存设置': 'Save Settings',

  // ---------- evaluation ----------
  '低光照': 'Low light',
  '强光': 'Bright light',
  '侧脸 15°': 'Profile 15°',
  '侧脸 30°': 'Profile 30°',
  '混淆矩阵': 'Confusion Matrix',
  'ROC 曲线': 'ROC Curve',
  '阈值调优': 'Threshold Tuning',
  '推理耗时': 'Inference Latency',
  '数据集分布': 'Dataset Distribution',
  '鲁棒性测试': 'Robustness Test',
  '评估报告加载失败': 'Failed to load evaluation report',
  '判定阈值': 'Decision Threshold',
  '准确率': 'Accuracy',
  '识别准确率': 'Recognition Accuracy',
  '人脸检出率': 'Face Detection Rate',
  'ms / 帧': 'ms / frame',
  '识别引擎': 'Engine',
  'OpenCV 官方 ONNX 模型': 'OpenCV official ONNX model',
  'dlib ResNet 模型': 'dlib ResNet model',
  '精确率': 'Precision',
  '召回率': 'Recall',
  '检出率': 'Detection Rate',
  '单帧耗时': 'Latency / Frame',
  '底库 / 测试': 'Gallery / Probe',
  '尚未生成评估报告，请先运行后端评估脚本':
    'No evaluation report yet. Run the backend evaluation script first.',
  '离线模型评估': 'Offline Model Evaluation',
  '报告生成于 {date}': 'Report generated at {date}',
  '最新评估结果': 'Latest evaluation results',
  '{people} 人 / {images} 张图像': '{people} people / {images} images',
  '刷新报告': 'Refresh',
  'SFace 准确率': 'SFace Accuracy',
  '测试集 {count} 张正脸': '{count} frontal images in the probe set',
  '越接近 1 表示区分能力越强': 'Closer to 1 indicates better discrimination',
  '单帧推理耗时': 'Latency per Frame',
  '测试底库': 'Gallery Size',
  '{ratio}% 底库 / {rest}% 测试 · seed {seed}':
    '{ratio}% gallery / {rest}% probe · seed {seed}',
  'ROC 曲线对比': 'ROC Curve Comparison',
  '正样本为同一人，负样本为不同人的人脸特征对':
    'Positive pairs are the same person; negative pairs are different people',
  '同一 CPU 环境下的平均处理时间': 'Average processing time on the same CPU',
  '判定阈值对准确率的影响 · 虚线为当前生产阈值':
    'Effect of the decision threshold on accuracy · dashed line marks the production threshold',
  '低光照、强光与侧脸场景下的表现':
    'Performance under low light, bright light, and profile poses',
  '引擎指标明细': 'Engine Metrics',
  '测试协议：按身份分层 70% 底库 / 30% 探针，随机种子 42':
    'Protocol: identity-stratified 70% gallery / 30% probe, random seed 42',
  '准确率、精确率、召回率与 F1 均在当前判定阈值下计算':
    'Accuracy, precision, recall, and F1 are computed at the current decision threshold',
  '指标说明': 'Metric Notes',
  '测试集来自公开 LFW 子集与自采样本，共 {people} 个身份、{images} 张图像，规模较小，指标用于验证工程链路与模型选型，不等同于生产环境基准。':
    'The test set combines a public LFW subset and self-collected samples: {people} identities and {images} images. The scale is small; these metrics validate the engineering pipeline and model choice, not a production benchmark.',
  '实验图表': 'Experiment Charts',
  '由评估脚本自动生成，点击可查看大图':
    'Generated by the evaluation script; click to enlarge',
  '离线生成': 'Generated Offline',
  '复现方式': 'Reproduction',
  '脚本会重新划分数据、评估两个引擎并覆盖静态目录中的报告与图表。':
    'The script re-splits the data, evaluates both engines, and overwrites the report and charts in the static directory.',

  // ---------- kiosk ----------
  '浏览器拒绝了摄像头权限。请点击地址栏的摄像头图标允许访问，然后重试；也可以使用右侧「上传照片识别」进行演示。':
    'The browser denied camera access. Allow it from the address bar and try again, or use "Upload Photo" on the right for a demo.',
  '没有检测到可用摄像头，请连接摄像头后重试，或使用上传照片演示。':
    'No camera detected. Connect a camera and try again, or use the photo-upload demo.',
  '摄像头正被其他程序占用，请关闭占用摄像头的应用后重试。':
    'The camera is in use by another application. Close it and try again.',
  '无法启动摄像头，请检查设备与浏览器权限后重试。':
    'Unable to start the camera. Check the device and browser permissions, then retry.',
  '摄像头未开启': 'Camera off',
  '实时识别中': 'Live recognition',
  '连接已断开': 'Disconnected',
  '识别服务连接异常': 'Recognition service error',
  '请正对摄像头并眨一下眼': 'Face the camera and blink once',
  '活体检测已关闭': 'Liveness detection is off',
  '打卡成功': 'Check-in successful',
  '签退成功': 'Check-out successful',
  '今日已打卡': 'Already checked in today',
  '未识别到已登记员工': 'No enrolled employee recognized',
  '活体检测未通过，请重试': 'Liveness check failed. Please try again.',
  '未检测到眨眼，请重试': 'No blink detected. Please try again.',
  '识别服务返回错误': 'Recognition service returned an error',
  '未识别': 'Unrecognized',
  '登录状态已失效，请重新登录后再打卡':
    'Your session has expired. Please sign in again before checking in.',
  '照片识别失败': 'Photo recognition failed',
  '读取图片失败': 'Failed to read the image',
  '实时识别画面': 'Live Recognition',
  '{engine} 引擎 · {count} 张底库': '{engine} engine · {count} face embeddings',
  '正在读取识别引擎信息': 'Reading recognition engine info',
  '开启摄像头后，站到画面中央并眨一下眼即可完成打卡。':
    'Turn on the camera, stand in the center, and blink once to check in.',
  '启动摄像头开始打卡': 'Start Camera',
  '签到模式': 'Check-in mode',
  '签退模式': 'Check-out mode',
  '活体检测开': 'Liveness on',
  '请调整位置后重试': 'Adjust your position and try again',
  '签到 {time}': 'Check-in {time}',
  '签退 {time}': 'Check-out {time}',
  '停止打卡': 'Stop',
  '请确保面部完整出现在取景框内，光线均匀':
    'Keep your full face inside the frame with even lighting',
  '照片识别仅用于演示，不会写入考勤；点击按钮可启动实时打卡':
    'Photo recognition is demo-only and does not write attendance. Start the camera for live check-in.',
  '点击画面中央按钮启动摄像头；没有摄像头时可用右侧照片识别演示':
    'Click the center button to start the camera; without a camera, use the photo demo on the right',
  '人脸特征仅保存在本地数据库，原始视频不作留存':
    'Face embeddings are stored only in the local database; raw video is not retained',
  '摄像头启动失败': 'Camera Failed to Start',
  '识别状态': 'Recognition Status',
  '正在识别照片': 'Recognizing photo',
  '照片识别完成': 'Photo recognition complete',
  '未检测到人脸': 'No face detected',
  '等待人脸进入画面': 'Waiting for a face',
  '正在比对底库': 'Matching against gallery',
  '照片识别演示 · 不写入考勤': 'Photo demo · no attendance written',
  '等待启动摄像头': 'Waiting for camera',
  '眨眼 {count} 次': '{count} blink(s)',
  '陌生人': 'Unknown person',
  '画面中未检测到人脸': 'No face detected in frame',
  '等待开启摄像头': 'Waiting for camera',
  '相似度 {value}% · {match}': 'Similarity {value}% · {match}',
  '已匹配底库': 'matched',
  '未匹配': 'no match',
  '请更换一张光线均匀的正脸照片': 'Try another evenly lit frontal photo',
  '正在比对底库，请稍候': 'Matching against the gallery…',
  '请正对镜头，保持面部无遮挡': 'Face the camera and keep your face unobstructed',
  '最近打卡': 'Recent Check-ins',
  '暂无打卡记录': 'No check-in records',
  '照片识别演示': 'Photo Recognition Demo',
  '不写考勤': 'No attendance',
  '没有摄像头？上传一张照片体验 SFace 识别与底库匹配。':
    'No camera? Upload a photo to try SFace recognition and gallery matching.',
  '上传照片识别': 'Upload Photo',
  '上传预览': 'Upload preview',
  '未检测到人脸，请换一张正脸照片':
    'No face detected. Try another frontal photo.',
  '推理耗时 {ms} ms': 'Inference {ms} ms',
  '第一步 · 正对镜头': 'Step 1 · Face the Camera',
  '站在取景框中央，避免逆光与遮挡面部':
    'Stand in the center of the frame; avoid backlight and obstructions',
  '第二步 · 眨一下眼': 'Step 2 · Blink Once',
  '眨眼动作用于活体检测，照片无法冒充':
    'The blink verifies liveness so photos cannot spoof the system',
  '第三步 · 自动打卡': 'Step 3 · Automatic Check-in',
  '稳定匹配 3 帧后自动写入签到 / 签退记录':
    'After 3 stable matching frames, check-in/out is recorded automatically',

  // ---------- backend messages ----------
  '当前账号未绑定员工': 'This account is not linked to an employee',
  '考勤记录不存在': 'Attendance record not found',
  '登录失败次数过多，请 5 分钟后再试':
    'Too many failed login attempts. Please try again in 5 minutes.',
  '用户名或密码错误': 'Incorrect username or password',
  '原密码不正确': 'Current password is incorrect',
  '密码修改成功': 'Password changed successfully',
  '部门名称已存在': 'Department name already exists',
  '部门编码已存在': 'Department code already exists',
  '部门不存在': 'Department not found',
  '该部门下仍有员工，无法删除':
    'This department still has employees and cannot be deleted',
  '工号已存在': 'Employee number already exists',
  '员工不存在': 'Employee not found',
  '请选择至少一张照片': 'Please select at least one photo',
  '人脸照片不存在': 'Face photo not found',
  '图片过大': 'Image is too large',
  '无法解码图片': 'Unable to decode the image',
  '上班时间必须早于下班时间': 'Work start time must be earlier than work end time',
  '无法解码视频帧': 'Unable to decode the video frame',
  '未识别到已登记员工，请先录入人脸':
    'No enrolled employee recognized. Please enroll faces first.',
  '活体检测未通过：未检测到眨眼，请重试':
    'Liveness check failed: no blink detected. Please try again.',
  '登录已过期，请重新登录': 'Session expired. Please log in again.',
  '无效的登录凭证': 'Invalid credentials',
  '账号不存在或已停用': 'Account does not exist or has been disabled',
  '请先登录': 'Please log in first',
  '需要管理员权限': 'Administrator permission required',
  '该员工已停用，无法打卡': 'This employee is disabled and cannot check in',
  '该员工当天已有考勤记录，请直接编辑':
    'This employee already has an attendance record for this date. Please edit it directly.',
  '未分配部门': 'Unassigned',
  '图片模糊，请保持对焦清晰': 'The image is blurry. Please keep it in focus.',
  '特征提取失败': 'Feature extraction failed',
  '与已有照片高度相似，已跳过': 'Too similar to an existing photo; skipped',
  '录入成功': 'Enrolled successfully',
  '人脸照片不属于该员工': 'The face photo does not belong to this employee',
  '活体检测超时，请重新开始': 'Liveness check timed out. Please start again.',
  '未检测到人脸，请正对摄像头': 'No face detected. Please face the camera.',
  '活体检测超时，请点击重新检测':
    'Liveness check timed out. Please click retry.',
  '正在检测眨眼…': 'Detecting blink…',
  '未检测': 'Not performed',

  // ---------- status helpers ----------
}

const MESSAGE_PATTERNS: Array<{ re: RegExp; en: (m: RegExpMatchArray) => string }> = [
  { re: /^(.+) 今日已签到$/, en: (m) => `${m[1]} has already checked in today` },
  { re: /^(.+) 签到成功$/, en: (m) => `${m[1]} checked in successfully` },
  { re: /^(.+) 今日已签退$/, en: (m) => `${m[1]} has already checked out today` },
  { re: /^(.+) 签退成功$/, en: (m) => `${m[1]} checked out successfully` },
  {
    re: /^(.+) 已停用（历史考勤记录保留）$/,
    en: (m) => `${m[1]} has been disabled (attendance history retained)`,
  },
  {
    re: /^文件超过 (\d+)MB 限制$/,
    en: (m) => `File exceeds the ${m[1]} MB limit`,
  },
  {
    re: /^人脸过小（(\d+)×(\d+)px），请靠近摄像头$/,
    en: (m) =>
      `Face is too small (${m[1]}×${m[2]} px). Please move closer to the camera.`,
  },
  { re: /^识别失败: (.*)$/, en: (m) => `Recognition failed: ${m[1]}` },
]

function interpolate(
  template: string,
  params?: Record<string, string | number>,
): string {
  if (!params) return template
  return template.replace(/\{(\w+)\}/g, (_, key: string) =>
    params[key] !== undefined ? String(params[key]) : `{${key}}`,
  )
}

export function translate(
  lang: Lang,
  text: string,
  params?: Record<string, string | number>,
): string {
  const template = lang === 'en' ? EN[text] ?? text : text
  return interpolate(template, params)
}

function detectLang(): Lang {
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    if (saved === 'zh' || saved === 'en') return saved
  } catch {
    /* storage may be unavailable */
  }
  const nav = typeof navigator !== 'undefined' ? navigator.language.toLowerCase() : ''
  return nav.startsWith('zh') ? 'zh' : 'en'
}

let currentLang: Lang = detectLang()

if (typeof document !== 'undefined') {
  dayjs.locale(currentLang === 'zh' ? 'zh-cn' : 'en')
}

export function getLang(): Lang {
  return currentLang
}

/** Translate using the current language (for non-React modules such as the API client). */
export function t(text: string, params?: Record<string, string | number>): string {
  return translate(currentLang, text, params)
}

/** Translate a backend message: exact dictionary entry first, then dynamic patterns. */
export function localize(message: string): string {
  if (currentLang === 'zh') return message
  const exact = EN[message]
  if (exact) return exact
  for (const rule of MESSAGE_PATTERNS) {
    const match = message.match(rule.re)
    if (match) return rule.en(match)
  }
  return message
}

/** Pick a dayjs format string for the active language. */
export function dateFormat(zhFormat: string, enFormat: string): string {
  return currentLang === 'zh' ? zhFormat : enFormat
}

/** Choose a count-aware unit label, e.g. 1 day / 2 days. */
export function countUnit(
  lang: Lang,
  count: number,
  zh: string,
  enOne: string,
  enMany: string,
): string {
  if (lang === 'zh') return zh
  return count === 1 ? enOne : enMany
}

const ATTENDANCE_STATUS_KEYS: Record<string, string> = {
  present: '正常',
  late: '迟到',
  early_leave: '早退',
  late_and_early_leave: '迟到且早退',
  absent: '缺勤',
  active: '在职',
  inactive: '已停用',
}

export function attendanceStatusText(status: string, fallback?: string): string {
  return t(ATTENDANCE_STATUS_KEYS[status] ?? fallback ?? status)
}

const RECOGNITION_RESULT_KEYS: Record<string, string> = {
  success: '识别成功',
  duplicate: '重复打卡',
  unknown: '陌生人',
  spoof: '活体拦截',
  error: '识别异常',
}

export function recognitionResultText(result: string, fallback?: string): string {
  return t(RECOGNITION_RESULT_KEYS[result] ?? fallback ?? result)
}

interface I18nContextValue {
  lang: Lang
  setLang: (lang: Lang) => void
  t: (text: string, params?: Record<string, string | number>) => string
}

const I18nContext = createContext<I18nContextValue | null>(null)

function applyDocumentLang(lang: Lang): void {
  if (typeof document === 'undefined') return
  document.documentElement.lang = lang === 'zh' ? 'zh-CN' : 'en'
  document.title =
    lang === 'zh' ? 'FaceAttend · 智慧人脸考勤系统' : 'FaceAttend · Smart Face Attendance System'
}

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(currentLang)

  const setLang = useCallback((next: Lang) => {
    currentLang = next
    try {
      localStorage.setItem(STORAGE_KEY, next)
    } catch {
      /* ignore */
    }
    dayjs.locale(next === 'zh' ? 'zh-cn' : 'en')
    applyDocumentLang(next)
    setLangState(next)
  }, [])

  useEffect(() => {
    dayjs.locale(currentLang === 'zh' ? 'zh-cn' : 'en')
    applyDocumentLang(currentLang)
  }, [])

  const value = useMemo<I18nContextValue>(
    () => ({
      lang,
      setLang,
      t: (text, params) => translate(lang, text, params),
    }),
    [lang, setLang],
  )

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>
}

export function useI18n(): I18nContextValue {
  const context = useContext(I18nContext)
  if (!context) throw new Error('useI18n must be used inside I18nProvider')
  return context
}
