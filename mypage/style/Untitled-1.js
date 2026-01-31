// 防抖工具函数：放在最顶部，HairLossApp之前（保留原始逻辑）
function debounce(fn, delay) {
    let timer = null;
    return function() {
        clearTimeout(timer);
        timer = setTimeout(() => fn.apply(this, arguments), delay);
    };
}

// 命名空间：封装所有功能，避免全局污染，保留原始容器名
const HairLossApp = {
    // 图表实例缓存：统一管理所有ECharts实例，便于resize和销毁
    chartInstances: [],
    // 单独缓存城市分布图表，避免和公共实例混在一起
    cityChartInstance: null,
    // 防抖resize事件处理器：用于移除重复绑定
    resizeHandler: null,

    // 【新增】移动端自适应配置：ECharts原生响应式，解决内部元素挤压
    // 自动根据屏幕宽度调整字体、图例、间距，核心解决手机端内部元素重叠
    responsiveConfig: {
        // 开启响应式
        responsive: true,
        // 屏幕断点适配（和CSS的768px/375px保持一致）
        mediaQuery: {
            // 平板/手机横屏（≤768px）
            '(max-width: 768px)': {
                fontSize: 10,
                textStyle: { fontSize: 10, color: '#666' },
                legend: { textStyle: { fontSize: 9, color: '#666' } },
                axisLabel: { fontSize: 9, color: '#666' },
                title: { textStyle: { fontSize: 14, color: '#666', fontWeight: 'bold' } }
            },
            // 手机竖屏（≤375px）：极致适配，字体更小
            '(max-width: 375px)': {
                fontSize: 8,
                textStyle: { fontSize: 8, color: '#666' },
                legend: { textStyle: { fontSize: 7, color: '#666' } },
                axisLabel: { fontSize: 7, color: '#666' },
                title: { textStyle: { fontSize: 12, color: '#666', fontWeight: 'bold' } },
                grid: { left: '8%', right: '8%', top: '12%', bottom: '20%', containLabel: true }
            }
        }
    },

    // 通用配置：抽离公共配置，便于统一修改【核心：新增全局统一文字样式】
    config: {
        fontSize: 14, // 基础字号
        // 全局统一文字样式：所有图表默认继承
        baseTextStyle: {
            color: '#666', // 统一文字主色（中性灰，适配所有背景）
            fontSize: 14,
            fontFamily: 'Microsoft YaHei, Arial, sans-serif' // 统一字体，跨端一致
        },
        // 标题专属样式（加粗+稍大字号，保持层级）
        titleStyle: {
            color: '#666',
            fontSize: 16,
            fontWeight: 'bold',
            fontFamily: 'Microsoft YaHei, Arial, sans-serif'
        },
        // 大标题样式（部分图表的主标题，比普通标题大一点）
        bigTitleStyle: {
            color: '#666',
            fontSize: 18,
            fontWeight: 'bold',
            fontFamily: 'Microsoft YaHei, Arial, sans-serif'
        },
        // 提示框样式（稍小字号，颜色深一点更清晰）
        tooltipStyle: {
            color: '#333',
            fontSize: 12,
            fontFamily: 'Microsoft YaHei, Arial, sans-serif'
        },
        // 系列标签样式（柱状图/饼图的数值标签，稍小字号）
        seriesLabelStyle: {
            color: '#666',
            fontSize: 12,
            fontFamily: 'Microsoft YaHei, Arial, sans-serif'
        },
        // 统一网格配置（解决斜排文字裁剪，全局统一间距）
        grid: {
            left: '5%',
            right: '5%',
            top: '10%',
            bottom: '20%', // 全局调大底部，适配所有x轴斜排文字，无需单独设置
            containLabel: true
        }
    },

    // —————————————— 新增：时间格式化方法（留言墙用） ——————————————
    formatTime(timestamp) {
        const date = new Date(timestamp);
        const year = date.getFullYear();
        const month = String(date.getMonth() + 1).padStart(2, '0');
        const day = String(date.getDate()).padStart(2, '0');
        const hour = String(date.getHours()).padStart(2, '0');
        const minute = String(date.getMinutes()).padStart(2, '0');
        const second = String(date.getSeconds()).padStart(2, '0');
        return `${year}-${month}-${day} ${hour}:${minute}:${second}`;
    },

    // ————————————————————— 1. 锚点切换逻辑 —————————————————————
    initAnchor() {
        // 获取所有章节区块
        const chapters = document.querySelectorAll('.chapter');
        // 默认显示第一个章节
        const defaultAnchor = '#voice-1';

        // 隐藏所有章节（排除第12章）
        function hideAllChapters() {
            chapters.forEach(chapter => {
                // 关键：跳过第12章，不执行隐藏操作
                if (chapter.id === 'voice-12') return;
                chapter.classList.remove('active');
            });
        }

        // 显示指定锚点的章节（同时确保12章始终显示）
        function showChapterByAnchor(anchor, isLoad = false) {
            hideAllChapters(); // 隐藏除12章外的所有章节
            const targetId = anchor.replace('#', '');
            const targetChapter = document.getElementById(targetId);

            // 激活目标章节（如第一章、第二章等）
            if (targetChapter) {
                targetChapter.classList.add('active');
                // 只有非页面加载时（点击锚点），才执行平滑滚动
                if (!isLoad) {
                    targetChapter.scrollIntoView({ behavior: 'smooth', block: 'start' });
                }
            }

            // 修复点1：强制激活第12章（变量名从chapter11改为chapter12）
            const chapter12 = document.getElementById('voice-12');
            if (chapter12) chapter12.classList.add('active');

            // 【修复】锚点切换延迟从50ms→100ms：确保移动端章节完全显示，容器宽高生效
            setTimeout(() => {
                HairLossApp.resizeCharts(); // 重绘图表
                HairLossApp.toggleCharts(true); // 重绘完成后显示图表
            }, 100);
        }

        // 页面加载时处理锚点（默认显示1+12章，传true不滚动）
        window.addEventListener('load', function() {
            const currentHash = window.location.hash || defaultAnchor;
            showChapterByAnchor(currentHash, true);
            // 【新增】页面加载完成后二次重绘：防止移动端初始尺寸异常
            setTimeout(() => HairLossApp.resizeCharts(), 300);
        });

        // 监听锚点变化（切换章节时仍保留12章显示，不传参默认滚动）
        window.addEventListener('hashchange', function() {
            const currentHash = window.location.hash;
            if (currentHash && currentHash.startsWith('#voice-')) {
                showChapterByAnchor(currentHash);
            }
        });
    },

    // ————————————————————— 2. ECharts通用工具方法 —————————————————————
    // 初始化ECharts实例（销毁旧实例+缓存新实例，避免内存泄漏）
    initEchart(domId, option) {
        const chartDom = document.getElementById(domId);
        if (!chartDom) {
            console.error(`未找到ID为${domId}的DOM元素`);
            return null;
        }

        // 销毁旧实例+从缓存移除
        const oldChart = window.echarts.getInstanceByDom(chartDom);
        if (oldChart) {
            window.echarts.dispose(chartDom);
            this.chartInstances = this.chartInstances.filter(chart => chart !== oldChart);
        }

        // 【新增】合并ECharts原生响应式配置+全局统一样式，解决内部元素挤压
        const finalOption = Object.assign(
            {},
            this.responsiveConfig,
            { textStyle: this.config.baseTextStyle }, // 全局注入统一文字样式，所有组件默认继承
            option
        );
        // 初始化新实例并缓存，加true强制覆盖配置，避免旧配置残留
        const chart = window.echarts.init(chartDom);
        chart.setOption(finalOption, true);
        this.chartInstances.push(chart);
        return chart;
    },

    // 【核心修复】批量重绘所有图表：移除城市图表的冗余判断，确保移动端100%重绘
    // 原问题：display === 'block'判断在移动端样式切换时失效，导致城市图表不重绘
    resizeCharts() {
        // 1. 重绘缓存的所有固定图表实例
        this.chartInstances.forEach(chart => {
            if (chart && typeof chart.resize === 'function') {
                chart.resize(); // 强制重绘，忽略容器状态
            }
        });

        // 2. 重绘动态城市图表：直接判空，移除display判断，确保移动端必重绘
        if (this.cityChartInstance && typeof this.cityChartInstance.resize === 'function') {
            this.cityChartInstance.resize();
        }
    },

    // 统一显示/隐藏所有图表（解决短暂错误显示）
    toggleCharts(show) {
        // 1. 处理缓存的所有固定图表（页面初始化的16个图表）
        this.chartInstances.forEach(chart => {
            if (chart && chart.getDom()) {
                chart.getDom().style.visibility = show ? 'visible' : 'hidden';
            }
        });
        // 2. 处理动态的城市分布图表（点击省份生成的）
        const cityChartEl = document.getElementById('cityDistribution');
        if (cityChartEl) cityChartEl.style.visibility = show ? 'visible' : 'hidden';
    },

    // ————————————————————— 3. 初始化所有业务图表 —————————————————————
    initCharts() {
        // 静态数据抽离：便于维护，不修改原始数据内容
        const chartData = {
            // 省份样本分布数据
            provinceData: [
                { name: '山东', value: 50 }, { name: '河北', value: 44 }, { name: '广东', value: 42 },
                { name: '湖南', value: 36 }, { name: '江苏', value: 35 }, { name: '湖北', value: 35 },
                { name: '浙江', value: 30 }, { name: '安徽', value: 23 }, { name: '河南', value: 22 },
                { name: '辽宁', value: 19 }, { name: '四川', value: 17 }, { name: '福建', value: 16 },
                { name: '广西', value: 15 }, { name: '山西', value: 14 }, { name: '天津', value: 13 },
                { name: '贵州', value: 12 }, { name: '江西', value: 12 }, { name: '吉林', value: 12 },
                { name: '内蒙古', value: 11 }, { name: '黑龙江', value: 10 }, { name: '云南', value: 9 },
                { name: '陕西', value: 7 }, { name: '重庆', value: 7 }, { name: '北京', value: 7 },
                { name: '新疆', value: 6 }, { name: '上海', value: 5 }, { name: '海南', value: 4 },
                { name: '甘肃', value: 4 }, { name: '青海', value: 3 }, { name: '西藏', value: 2 }
            ],
            // 省份对应城市数据（保留原始内容）
            cityData: {
                '山东': [
                    { name: '山东-威海', value: 8 }, { name: '山东-青岛', value: 6 }, { name: '山东-济南', value: 5 },
                    { name: '山东-烟台', value: 4 }, { name: '山东-临沂', value: 4 }, { name: '山东-潍坊', value: 4 },
                    { name: '山东-淄博', value: 3 }, { name: '山东-泰安', value: 3 }, { name: '山东-济宁', value: 3 },
                    { name: '山东-枣庄', value: 2 }, { name: '山东-东营', value: 2 }, { name: '山东-滨州', value: 2 },
                    { name: '山东-德州', value: 2 }, { name: '山东-聊城', value: 2 }, { name: '山东-菏泽', value: 1 }
                ],
                '河北': [
                    { name: '河北-石家庄', value: 8 }, { name: '河北-邯郸', value: 7 }, { name: '河北-保定', value: 7 },
                    { name: '河北-沧州', value: 5 }, { name: '河北-廊坊', value: 5 }, { name: '河北-唐山', value: 4 },
                    { name: '河北-衡水', value: 3 }, { name: '河北-邢台', value: 3 }, { name: '河北-秦皇岛', value: 2 },
                    { name: '河北-张家口', value: 1 }
                ],
                '广东': [
                    { name: '广东-佛山', value: 7 }, { name: '广东-广州', value: 6 }, { name: '广东-深圳', value: 6 },
                    { name: '广东-揭阳', value: 5 }, { name: '广东-东莞', value: 4 }, { name: '广东-中山', value: 3 },
                    { name: '广东-惠州', value: 3 }, { name: '广东-江门', value: 2 }, { name: '广东-湛江', value: 2 },
                    { name: '广东-茂名', value: 2 }, { name: '广东-肇庆', value: 1 }, { name: '广东-韶关', value: 1 }
                ],
                '湖南': [
                    { name: '湖南-郴州', value: 6 }, { name: '湖南-邵阳', value: 6 }, { name: '湖南-长沙', value: 5 },
                    { name: '湖南-永州', value: 4 }, { name: '湖南-衡阳', value: 4 }, { name: '湖南-株洲', value: 3 },
                    { name: '湖南-湘潭', value: 2 }, { name: '湖南-岳阳', value: 2 }, { name: '湖南-常德', value: 2 },
                    { name: '湖南-益阳', value: 1 }, { name: '湖南-娄底', value: 1 }
                ],
                '江苏': [
                    { name: '江苏-南通', value: 10 }, { name: '江苏-苏州', value: 5 }, { name: '江苏-南京', value: 4 },
                    { name: '江苏-无锡', value: 4 }, { name: '江苏-徐州', value: 3 }, { name: '江苏-常州', value: 3 },
                    { name: '江苏-连云港', value: 2 }, { name: '江苏-淮安', value: 1 }, { name: '江苏-盐城', value: 1 }
                ],
                '湖北': [
                    { name: '湖北-黄冈', value: 8 }, { name: '湖北-武汉', value: 7 }, { name: '湖北-荆州', value: 4 },
                    { name: '湖北-襄阳', value: 3 }, { name: '湖北-宜昌', value: 3 }, { name: '湖北-荆门', value: 3 },
                    { name: '湖北-孝感', value: 2 }, { name: '湖北-十堰', value: 2 }, { name: '湖北-鄂州', value: 1 },
                    { name: '湖北-随州', value: 1 }
                ],
                '浙江': [
                    { name: '浙江-湖州', value: 11 }, { name: '浙江-杭州', value: 5 }, { name: '浙江-金华', value: 4 },
                    { name: '浙江-宁波', value: 3 }, { name: '浙江-温州', value: 3 }, { name: '浙江-绍兴', value: 2 },
                    { name: '浙江-嘉兴', value: 1 }, { name: '浙江-衢州', value: 1 }
                ],
                '安徽': [
                    { name: '安徽-合肥', value: 5 }, { name: '安徽-阜阳', value: 4 }, { name: '安徽-芜湖', value: 3 },
                    { name: '安徽-蚌埠', value: 2 }, { name: '安徽-淮南', value: 2 }, { name: '安徽-马鞍山', value: 2 },
                    { name: '安徽-淮北', value: 1 }, { name: '安徽-铜陵', value: 1 }, { name: '安徽-安庆', value: 1 },
                    { name: '安徽-黄山', value: 1 }
                ],
                '河南': [
                    { name: '河南-郑州', value: 6 }, { name: '河南-洛阳', value: 4 }, { name: '河南-南阳', value: 3 },
                    { name: '河南-开封', value: 2 }, { name: '河南-平顶山', value: 2 }, { name: '河南-安阳', value: 1 },
                    { name: '河南-鹤壁', value: 1 }, { name: '河南-新乡', value: 1 }, { name: '河南-焦作', value: 1 },
                    { name: '河南-濮阳', value: 1 }
                ],
                '辽宁': [
                    { name: '辽宁-大连', value: 5 }, { name: '辽宁-沈阳', value: 4 }, { name: '辽宁-抚顺', value: 3 },
                    { name: '辽宁-鞍山', value: 2 }, { name: '辽宁-锦州', value: 2 }, { name: '辽宁-营口', value: 1 },
                    { name: '辽宁-阜新', value: 1 }, { name: '辽宁-辽阳', value: 1 }
                ],
                '四川': [
                    { name: '四川-成都', value: 6 }, { name: '四川-绵阳', value: 3 }, { name: '四川-南充', value: 2 },
                    { name: '四川-宜宾', value: 2 }, { name: '四川-德阳', value: 2 }, { name: '四川-泸州', value: 2 }
                ],
                '福建': [
                    { name: '福建-厦门', value: 5 }, { name: '福建-福州', value: 4 }, { name: '福建-泉州', value: 3 },
                    { name: '福建-漳州', value: 2 }, { name: '福建-莆田', value: 2 }
                ],
                '广西': [
                    { name: '广西-南宁', value: 4 }, { name: '广西-柳州', value: 3 }, { name: '广西-桂林', value: 3 },
                    { name: '广西-玉林', value: 2 }, { name: '广西-梧州', value: 2 }, { name: '广西-北海', value: 1 }
                ],
                '山西': [
                    { name: '山西-太原', value: 4 }, { name: '山西-大同', value: 3 }, { name: '山西-运城', value: 2 },
                    { name: '山西-临汾', value: 2 }, { name: '山西-长治', value: 2 }, { name: '山西-晋城', value: 1 }
                ],
                '天津': [{ name: '天津-天津', value: 13 }],
                '贵州': [
                    { name: '贵州-贵阳', value: 4 }, { name: '贵州-遵义', value: 3 }, { name: '贵州-毕节', value: 2 },
                    { name: '贵州-六盘水', value: 2 }, { name: '贵州-安顺', value: 1 }
                ],
                '江西': [
                    { name: '江西-南昌', value: 4 }, { name: '江西-赣州', value: 3 }, { name: '江西-上饶', value: 2 },
                    { name: '江西-九江', value: 2 }, { name: '江西-宜春', value: 1 }
                ],
                '吉林': [
                    { name: '吉林-长春', value: 5 }, { name: '吉林-吉林', value: 3 }, { name: '吉林-四平', value: 2 },
                    { name: '吉林-延边', value: 2 }
                ],
                '内蒙古': [
                    { name: '内蒙古-呼和浩特', value: 4 }, { name: '内蒙古-包头', value: 3 },
                    { name: '内蒙古-赤峰', value: 2 }, { name: '内蒙古-鄂尔多斯', value: 2 }
                ],
                '黑龙江': [
                    { name: '黑龙江-哈尔滨', value: 4 }, { name: '黑龙江-大庆', value: 2 },
                    { name: '黑龙江-齐齐哈尔', value: 2 }, { name: '黑龙江-牡丹江', value: 2 }
                ],
                '云南': [
                    { name: '云南-昆明', value: 4 }, { name: '云南-曲靖', value: 2 }, { name: '云南-玉溪', value: 1 },
                    { name: '云南-大理', value: 1 }, { name: '云南-保山', value: 1 }
                ],
                '陕西': [
                    { name: '陕西-西安', value: 4 }, { name: '陕西-宝鸡', value: 1 }, { name: '陕西-咸阳', value: 1 },
                    { name: '陕西-渭南', value: 1 }
                ],
                '重庆': [{ name: '重庆-重庆', value: 7 }],
                '北京': [{ name: '北京-北京', value: 7 }],
                '新疆': [
                    { name: '新疆-乌鲁木齐', value: 3 }, { name: '新疆-伊犁', value: 2 }, { name: '新疆-喀什', value: 1 }
                ],
                '上海': [{ name: '上海-上海', value: 5 }],
                '海南': [{ name: '海南-海口', value: 2 }, { name: '海南-三亚', value: 2 }],
                '甘肃': [
                    { name: '甘肃-兰州', value: 2 }, { name: '甘肃-天水', value: 1 }, { name: '甘肃-酒泉', value: 1 }
                ],
                '青海': [{ name: '青海-西宁', value: 2 }, { name: '青海-海东', value: 1 }],
                '西藏': [{ name: '西藏-拉萨', value: 2 }]
            },
            // 脱发情绪数据（保留原始内容）
            anxietyData: [
                { value: 218, name: '焦虑' }, { value: 185, name: '烦躁' },
                { value: 156, name: '担忧' }, { value: 98, name: '自卑' },
                { value: 65, name: '无明显情绪' }
            ]
        };

        // 3.1 受试人群省份分布（中国地图）- 容器名：provinceDistribution
        const provinceDistribution = this.initEchart('provinceDistribution', {
            tooltip: {
                trigger: 'item',
                formatter: '{b}：{c}份样本（占比{d}%）',
                textStyle: this.config.tooltipStyle
            },
            visualMap: {
                min: 0,
                max: 50,
                left: 'left',
                top: 'bottom',
                text: ['样本量高', '样本量低']
            },
            series: [
                {
                    name: '样本量',
                    type: 'map',
                    mapType: 'china',
                    roam: false,
                    label: { show: true },
                    data: chartData.provinceData,
                    emphasis: { label: { color: '#fff' }, itemStyle: { areaColor: '#e87c25' } }
                }
            ]
        });

        // 省份点击交互：显示城市分布 - 容器名：cityDistribution
        provinceDistribution?.on('click', (params) => {
            try {
                // 1. 先获取城市分布容器，确保容器存在
                const cityDom = document.getElementById('cityDistribution');
                if (!cityDom) {
                    console.error('未找到cityDistribution容器');
                    alert('未找到城市分布图表容器，请检查容器ID是否正确');
                    return;
                }

                // 2. 先显示容器，强制触发重排确保宽高生效
                cityDom.style.display = 'block';
                cityDom.style.visibility = 'hidden'; // 【新增】先隐藏，避免渲染过程中闪烁
                cityDom.offsetHeight; // 强制DOM重排，获取正确宽高

                // 3. 销毁旧的城市图表实例（单独管理）
                if (this.cityChartInstance) {
                    window.echarts.dispose(this.cityChartInstance.getDom());
                    this.cityChartInstance = null;
                }

                // 4. 初始化新的城市图表，单独缓存，不加入公共chartInstances
                this.cityChartInstance = window.echarts.init(cityDom);
                // 【新增】城市图表也加响应式配置+统一样式，解决手机端饼图挤压
                const cityOption = Object.assign(
                    {},
                    this.responsiveConfig,
                    { textStyle: this.config.baseTextStyle },
                    {
                        title: { text: `${params.name} 样本城市分布`, left: 'center', textStyle: this.config.titleStyle },
                        tooltip: {
                            trigger: 'item',
                            formatter: '{b}：{c}份样本',
                            textStyle: this.config.tooltipStyle
                        },
                        series: [
                            {
                                name: '城市样本量',
                                type: 'pie',
                                radius: ['40%', '70%'],
                                center: ['50%', '50%'],
                                data: chartData.cityData[params.name] || [{ name: '暂无数据', value: 0 }],
                                label: { textStyle: this.config.seriesLabelStyle }
                            }
                        ]
                    }
                );
                this.cityChartInstance.setOption(cityOption, true);

                // 【核心修复】城市图表双重resize：先强制重绘，再延迟重绘，确保移动端宽高正确
                this.cityChartInstance.resize();
                setTimeout(() => this.cityChartInstance.resize(), 50);
                // 显示图表+平滑滚动
                cityDom.style.visibility = 'visible';
                cityDom.scrollIntoView({ behavior: 'smooth', block: 'start' });

            } catch (error) {
                console.error('省份点击交互出错：', error);
                alert(`加载城市数据失败：${error.message}`);
            }
        });

        // 3.2 脱发程度分布 - 容器名：hairLossDegree
        this.initEchart('hairLossDegree', {
            tooltip: {
                trigger: 'item',
                formatter: '{b}：{c}%',
                textStyle: this.config.tooltipStyle
            },
            legend: { orient: 'horizontal', bottom: 0 },
            series: [
                {
                    name: '脱发程度',
                    type: 'pie',
                    radius: ['40%', '70%'],
                    center: ['50%', '50%'],
                    data: [
                        { value: 0, name: '无脱发' },
                        { value: 18.77, name: '轻微脱发' },
                        { value: 40.61, name: '中度脱发' },
                        { value: 40.61, name: '严重脱发' }
                    ],
                    label: {
                        textStyle: this.config.seriesLabelStyle,
                        // 核心：拆分标签文字，每个字符后加换行符，实现竖排
                        formatter: (params) => params.name.split('').join('\n')
                    }
                }
            ]
        });

        // 第一步：定义两个图表的配置模板（抽离公共配置，减少冗余）
const chartConfigs = {
  // 按专业的配置（原zytf）
  major: {
    title: {
      text: '大学生脱发程度分布（按专业）',
      left: 'center',
      textStyle: this.config.titleStyle
    },
    tooltip: {
      trigger: 'item',
      axisPointer: { type: 'shadow' },
      formatter: '{b}<br/>{a}：<strong>{c}%</strong>',
      backgroundColor: 'rgba(255,255,255,0.95)',
      borderColor: '#ccc',
      borderWidth: 1,
      padding: 10,
      textStyle: this.config.tooltipStyle
    },
    legend: {
      data: ['轻微脱发', '中度脱发', '严重脱发'],
      bottom: 0,
      left: 'center',
      itemGap: 30,
      textStyle: this.config.baseTextStyle
    },
    grid: { ...this.config.grid, top: 60, bottom: 40, containLabel: true },
    xAxis: {
      type: 'category',
      data: ['文史类', '理工类'],
      axisLabel: {
        align: 'center',
        textStyle: this.config.baseTextStyle
      },
      axisLine: { lineStyle: { color: '#eee' } },
      axisTick: { show: false }
    },
    yAxis: {
      type: 'value',
      name: '占比（%）',
      max: 60,
      axisLabel: {
        formatter: '{value}%',
        textStyle: this.config.baseTextStyle
      },
      axisLine: { lineStyle: { color: '#eee' } },
      splitLine: { lineStyle: { color: '#f5f5f5' } },
      axisTick: { show: false }
    },
    series: [
      {
        name: '轻微脱发',
        type: 'bar',
        data: [37.6, 43.56],
        itemStyle: { color: '#40a9ff', borderRadius: [4, 4, 0, 0] },
        barWidth: 30
      },
      {
        name: '中度脱发',
        type: 'bar',
        data: [43.8, 37.5],
        itemStyle: { color: '#52c41a', borderRadius: [4, 4, 0, 0] },
        barWidth: 30
      },
      {
        name: '严重脱发',
        type: 'bar',
        data: [18.6, 18.94],
        itemStyle: { color: '#ff4d4f', borderRadius: [4, 4, 0, 0] },
        barWidth: 30
      }
    ]
  },
  // 按年级+性别的配置（原gradeMajorChart）
  gradeGender: {
    title: { text: '大一至大四学生脱发程度分布（按性别）', left: 'center', textStyle: this.config.titleStyle },
    tooltip: {
      trigger: 'item',
      axisPointer: { type: 'shadow' },
      backgroundColor: 'rgba(255,255,255,0.95)',
      borderColor: '#ccc',
      borderWidth: 1,
      padding: 10,
      textStyle: this.config.tooltipStyle
    },
    legend: {
      data: ['轻微脱发', '中度脱发', '严重脱发'],
      bottom: 0,
      left: 'center',
      itemGap: 30
    },
    grid: { ...this.config.grid, bottom: 30 },
    xAxis: {
      type: 'value',
      name: '占比（%）',
      max: 60,
      axisLabel: { formatter: '{value}%' },
      axisLine: { lineStyle: { color: '#eee' } },
      splitLine: { lineStyle: { color: '#f5f5f5' } }
    },
    yAxis: {
      type: 'category',
      data: ['大一男', '大二男', '大三男', '大四男', '大一女', '大二女', '大三女', '大四女'],
      axisLabel: { interval: 0, align: 'right' },
      axisLine: { lineStyle: { color: '#eee' } },
      axisTick: { show: false }
    },
    series: [
      { name: '轻微脱发', type: 'bar', data: [21.1, 21.6, 20.8, 18.6, 16.3, 14.5, 18.1, 18.4], itemStyle: { color: '#40a9ff' }, barWidth: 10 },
      { name: '中度脱发', type: 'bar', data: [39.4, 41.9, 47.2, 40.7, 49.0, 38.2, 37.5, 30.6], itemStyle: { color: '#52c41a' }, barWidth: 10 },
      { name: '严重脱发', type: 'bar', data: [39.4, 36.5, 31.9, 40.7, 34.7, 47.4, 44.4, 51.0], itemStyle: { color: '#ff4d4f' }, barWidth: 10 }
    ]
  }
};

// 第二步：初始化默认图表（首屏显示「按专业」）
this.initEchart('hairLossCrossChart', chartConfigs.major);

// 第三步：监听下拉菜单切换事件
document.getElementById('hairLossCrossSelect').addEventListener('change', (e) => {
  const type = e.target.value;
  // 重新渲染选中的图表
  this.initEchart('hairLossCrossChart', chartConfigs[type]);
});
        // 3.5 脱发情绪表现统计 - 容器名：anxietyDegree
        this.initEchart('anxietyDegree', {
    tooltip: {
        trigger: 'item',
        backgroundColor: 'rgba(255,255,255,0.95)',
        borderColor: '#ccc',
        borderWidth: 1,
        padding: 10,
        textStyle: this.config.tooltipStyle
    },
    legend: {
        orient: 'horizontal',
        bottom: 0,
        data: ['焦虑', '烦躁', '担忧', '自卑', '无明显情绪']
    },
    series: [
        {
            name: '情绪类型',
            type: 'pie',
            radius: ['30%', '50%'],
            center: ['50%', '50%'],
            avoidLabelOverlap: false,
            itemStyle: { borderColor: '#fff', borderWidth: 1 },
            label: {
                show: true,
                position: 'outside',
                // 核心修改：用\n拆分文本，实现竖向显示，可按需调整拆分规则
                formatter: '{b}\n{c}人\n({d}%)',
                textStyle: {
                    ...this.config.seriesLabelStyle,
                    align: 'center' // 可选：文字居中，竖向显示更整齐
                }
            },
            labelLine: { 
                show: true, 
                length: 15, // 微调：缩短第一段指引线，适配竖向标签
                length2: 10 
            },
            data: chartData.anxietyData,
            color: ['#ff4d4f', '#fa8c16', '#fadb14', '#722ed1', '#52c41a']
        }
    ]
});

        // 3.6 脱发主要诱因 - 容器名：hairLossReason
        this.initEchart('hairLossReason', {
            tooltip: {
                trigger: 'item',
                formatter: '{b}：{c}%<br/>选择人数：{d}人',
                textStyle: this.config.tooltipStyle
            },
            grid: { ...this.config.grid, bottom: '3%' }, // 单独调整底部，适配横向柱状图
            xAxis: {
                type: 'value',
                name: '占比(%)',
                axisLabel: { formatter: '{value}%' },
                max: 100
            },
            yAxis: {
                type: 'category',
                data: ['遗传', '洗发产品不当', '饮食不规律', '频繁烫染', '其他', '熬夜', '压力过大', '环境污染'],
                axisLabel: { interval: 0 }
            },
            series: [
                {
                    name: '脱发原因占比',
                    type: 'bar',
                    data: [78.35, 66.28, 66.09, 63.6, 58.05, 49.81, 36.59, 35.06],
                    itemStyle: {
                        color: function(params) {
                            const colors = ['#ef4444', '#f97316', '#eab308', '#22c55e', '#06b6d4', '#3b82f6', '#8b5cf6', '#ec4899'];
                            return colors[params.dataIndex] || '#e87c25';
                        },
                        borderRadius: [0, 4, 4, 0]
                    },
                    barWidth: '40%'
                }
            ]
        });

        // 3.7 防脱产品选择占比 - 容器名：cpxz
        this.initEchart('cpxz', {
            tooltip: {
                trigger: 'item',
                formatter: '{b}：{c}%',
                textStyle: this.config.tooltipStyle
            },
            grid: this.config.grid,
            xAxis: {
                type: 'category',
                data: ['防脱洗发水', '生发液', '药物（如米诺地尔）', '食疗补品', '头皮按摩仪', '假发或发片', '其他'],
                axisLabel: {
                    interval: 0,
                    rotate: 45,
                    align: 'right'
                }
            },
            yAxis: {
                type: 'value',
                name: '占比(%)',
                axisLabel: { formatter: '{value}%' }
            },
            series: [{
                name: '选择依据',
                type: 'bar',
                data: [40.04, 25.67, 63.60, 77.39, 21.46, 27.59, 59.39],
                itemStyle: { color: '#27727b' },
                label: {
                    show: true,
                    position: 'top',
                    textStyle: this.config.seriesLabelStyle
                }
            }]
        });

        // 3.8 产品选择依据 - 容器名：xzyj
        this.initEchart('xzyj', {
            tooltip: {
                trigger: 'item',
                formatter: '{b}：{c}%',
                textStyle: this.config.tooltipStyle
            },
            grid: this.config.grid,
            xAxis: {
                type: 'category',
                data: ['朋友推荐', '网红/博主推广', '医生建议', '品牌知名度', '价格', '成分安全性', '其他'],
                axisLabel: {
                    interval: 0,
                    rotate: 45,
                    align: 'right'
                }
            },
            yAxis: {
                type: 'value',
                name: '占比(%)',
                axisLabel: { formatter: '{value}%' }
            },
            series: [{
                name: '选择依据',
                type: 'bar',
                data: [68.2, 69.16, 73.75, 58.43, 35.63, 27.39, 28.16],
                itemStyle: { color: '#27727b' },
                label: {
                    show: true,
                    position: 'top',
                    textStyle: this.config.seriesLabelStyle
                }
            }]
        });

        // 3.9 价格接受度 - 容器名：priceAcceptance
        this.initEchart('priceAcceptance', {
    tooltip: {
        trigger: 'item',
        formatter: '{b}：{c}%',
        textStyle: this.config.tooltipStyle
    },
    legend: { 
        orient: 'horizontal', 
        bottom: 0,
        data: ['≤50元', '50-100元', '100-200元', '≥300元'] // 显式补全data，避免图例匹配异常
    },
    series: [
        {
            name: '价格接受度',
            type: 'pie',
            radius: ['30%', '50%'],
            center: ['50%', '50%'],
            data: [
                { value: 6.9, name: '≤50元' },
                { value: 35.82, name: '50-100元' },
                { value: 36.59, name: '100-200元' },
                { value: 20.69, name: '≥300元' }
            ],
            itemStyle: { borderColor: '#fff', borderWidth: 1 }, // 可选：饼图区块加白边，更清晰
            label: { 
                textStyle: this.config.seriesLabelStyle,
                show: true, // 显式声明显示标签
                position: 'outside', // 核心：标签放在饼图外侧（原代码缺，必须加）
                formatter: '{b}\n{c}%', // 核心：\n拆分文本，实现竖向显示（名称一行+百分比一行）
                align: 'center' // 可选：文字居中，竖向显示更整齐
            },
            labelLine: { // 核心：添加指引线（外侧标签必需，原代码缺）
                show: true,
                length: 15, // 第一段指引线长度
                length2: 10 // 第二段指引线长度
            }
        }
    ]
});

        // 3.10 市场问题 - 容器名：scwt
        this.initEchart('scwt', {
            title: {
                text: '防脱市场问题投票',
                left: 'center',
                textStyle: this.config.bigTitleStyle
            },
            tooltip: {
                trigger: 'axis',
                axisPointer: { type: 'shadow' },
                formatter: '{b}: {c}人',
                textStyle: this.config.tooltipStyle
            },
            grid: this.config.grid,
            xAxis: {
                type: 'category',
                data: ['产品虚假宣传', '价格虚高', '效果参差不齐', '缺乏科学依据', '针对大学生的产品太少', '其他'],
                axisLabel: {
                    interval: 0,
                    rotate: 45,
                    align: 'right'
                }
            },
            yAxis: {
                type: 'value',
                name: '选择次数',
                axisLabel: { formatter: '{value}人' }
            },
            series: [
                {
                    name: '选择次数',
                    type: 'bar',
                    data: [407, 345, 360, 223, 239, 221],
                    itemStyle: {
                        color: ['#ff4d4f', '#fa8c16', '#fadb14', '#722ed1', '#52c41a', '#1890ff'],
                        borderRadius: 4
                    },
                    label: {
                        show: true,
                        position: 'top',
                        textStyle: this.config.seriesLabelStyle
                    }
                }
            ]
        });

        // 3.11 大学生对防脱产品的需求 - 容器名：cpxq
        this.initEchart('cpxq', {
             title: {
                text: '大学生对防脱市场的需求',
                left: 'center',
                textStyle: this.config.bigTitleStyle
            },
			tooltip: {
                trigger: 'axis',
                axisPointer: { type: 'shadow' },
                formatter: '{b}: {c}人',
                textStyle: this.config.tooltipStyle
            },
            grid: this.config.grid,
            xAxis: {
                type: 'category',
                data: ['价格亲民', '成分天然', '便携使用', '科学背书', '隐私友好（如无强烈药味）', '其他'],
                axisLabel: {
                    interval: 0,
                    rotate: 45,
                    align: 'right'
                }
            },
            yAxis: {
                type: 'value',
                name: '选择人数（人）',
                axisLabel: { formatter: '{value}人' },
                min: 0,
                splitLine: { show: true, lineStyle: { type: 'dashed', opacity: 0.6 } }
            },
            series: [
                {
                    name: '大学生对防脱产品的需求',
                    type: 'bar',
                    data: [407, 345, 360, 223, 329, 221],
                    itemStyle: {
                        color: ['#22c55e', '#3b82f6', '#f59e0b', '#8b5cf6', '#64748b', '#94a3b8'],
                        borderRadius: [5, 5, 0, 0]
                    },
                    label: {
                        show: true,
                        position: 'top',
                        textStyle: this.config.seriesLabelStyle
                    }
                }
            ]
        });

        // 3.12 有效防脱措施投票 - 容器名：gaibianChart
        this.initEchart('gaibianChart', {
            title: {
                text: '有效防脱措施投票',
                left: 'center',
                textStyle: this.config.bigTitleStyle
            },
            tooltip: {
                trigger: 'axis',
                axisPointer: { type: 'shadow' },
                formatter: '{b}: {c}人',
                textStyle: this.config.tooltipStyle
            },
            grid: this.config.grid,
            xAxis: {
                type: 'category',
                data: ['改善生活习惯', '使用合规产品', '心理疏导', '医疗干预', '其他'],
                axisLabel: {
                    interval: 0,
                    rotate: 45,
                    align: 'right',
                    margin: 10 // 移动端防文字裁剪，贴合适配逻辑
                }
            },
            yAxis: {
                type: 'value',
                name: '选择次数',
                axisLabel: { formatter: '{value}人' }
            },
            series: [
                {
                    name: '大学生选择人数',
                    type: 'bar',
                    data: [292, 231, 229, 329, 362],
                    itemStyle: {
                        color: ['#ff4d4f', '#fa8c16', '#fadb14', '#722ed1', '#52c41a'],
                        borderRadius: 4
                    },
                    label: {
                        show: true,
                        position: 'top',
                        textStyle: this.config.seriesLabelStyle
                    }
                }
            ]
        });

        // 3.13 统一绑定resize事件：防抖+只绑定一次，批量处理所有图表
        window.removeEventListener('resize', this.resizeHandler);
        this.resizeHandler = debounce(() => { this.resizeCharts(); }, 50);
        window.addEventListener('resize', this.resizeHandler);
    },

    // ————————————————————— 4. 交互逻辑（分支剧情、留言墙） —————————————————————
    initInteraction() {
        // 分支剧情交互：显示选择结果
        window.showResult = function(resultId) {
            const allResults = document.querySelectorAll('.branch-result');
            allResults.forEach(item => { item.style.display = 'none'; });
            const targetResult = document.getElementById(resultId);
            if (targetResult) {
                targetResult.style.display = 'block';
                targetResult.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
            }
        };

        // 留言墙提交逻辑
        window.addComment = () => {
            const input = document.getElementById('commentInput');
            if (!input) return; // 输入框不存在则直接返回，避免报错
            const commentText = input.value.trim();
            // 空内容校验+自动聚焦
            if (!commentText) {
                alert('请输入留言内容！');
                input.focus();
                return;
            }

            // 1. 从localStorage读取现有留言，无数据则为空数组
            const comments = JSON.parse(localStorage.getItem('comments') || '[]');
            // 2. 添加新留言（文本+时间戳）
            comments.push({ text: commentText, time: Date.now() });
            // 3. 存回localStorage（必须转JSON字符串）
            localStorage.setItem('comments', JSON.stringify(comments));
            // 4. 重新渲染留言列表
            HairLossApp.renderComments();
            // 5. 清空输入框并聚焦，方便连续留言
            input.value = '';
            input.focus();
        };
    },

    // —————————————— 新增：渲染留言到页面（顶层方法，和其他方法同级） ——————————————
    renderComments() {
        // 兼容两种常见ID：comment-list（中划线）/commentList（小驼峰）
        const commentList = document.getElementById('comment-list') || document.getElementById('commentList');
        if (!commentList) {
            console.warn('未找到留言列表容器，请检查HTML中的ID（comment-list/commentList）');
            return;
        }
        commentList.innerHTML = ''; // 清空原有列表，防止重复渲染
        // 从localStorage读取留言，无数据则返回空数组
        const comments = JSON.parse(localStorage.getItem('comments') || '[]');
        // 倒序渲染，保证最新留言在最上方
        comments.reverse().forEach(item => {
            const newComment = document.createElement('div');
            newComment.className = 'comment-item';
            // 拼接留言内容和格式化时间，保留样式扩展空间
            newComment.innerHTML = `
                <div class="comment-text" style="color:${this.config.baseTextStyle.color};font-size:${this.config.baseTextStyle.fontSize}px;">${item.text}</div>
                <div class="comment-time" style="font-size:${this.config.seriesLabelStyle.fontSize}px;color:#999;margin-top:5px;text-align:right;">
                    ${HairLossApp.formatTime(item.time)}
                </div>
            `;
            commentList.appendChild(newComment);
        });
    },

    // ————————————————————— 5. 回到顶部功能 —————————————————————
    initBackToTop() {
        const backToTopBtn = document.getElementById('backToTop');
        if (!backToTopBtn) return;
        // 监听滚动控制按钮显隐
        window.addEventListener('scroll', () => {
            const scrollTop = document.documentElement.scrollTop || document.body.scrollTop;
            backToTopBtn.style.display = scrollTop > 200 ? 'block' : 'none';
        });
        // 点击平滑回顶
        backToTopBtn.addEventListener('click', () => {
            window.scrollTo({ top: 0, behavior: 'smooth' });
        });
    },
	
	// 方法论折叠/展开功能
toggleMethodology() {
        const content = document.getElementById('methodology-content');
        if (content.style.display === 'none' || content.style.display === '') {
            content.style.display = 'block';
        } else {
            content.style.display = 'none';
        }
},

    // ————————————————————— 6. 应用总初始化入口 —————————————————————
    init() {
        // DOM完全加载后执行所有初始化，避免DOM未渲染导致的问题
        document.addEventListener('DOMContentLoaded', () => {
            // —————————— 新增：移到这里的viewport设置逻辑 ——————————
            const isMobile = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);
            const viewportMeta = document.getElementById('dynamicViewport');
            if (viewportMeta) { // 判空保险
                viewportMeta.setAttribute('content', isMobile
                    ? 'width=device-width, initial-scale=0.75, maximum-scale=2.0, user-scalable=yes'
                    : 'width=device-width, initial-scale=1.0, user-scalable=yes'
                );
            }
            this.initAnchor();        // 锚点切换
            this.renderComments();    // 初始化渲染留言
            // 【修复】图表初始化延迟从50ms→100ms：适配移动端DOM渲染慢的问题，确保宽高生效
            setTimeout(() => {
                this.initCharts();      // 图表初始化（延迟确保DOM宽高正确）
            }, 100);
            this.initInteraction();   // 分支剧情+留言墙
            this.initBackToTop();     // 回到顶部
        });
    }
};

// 启动整个应用
HairLossApp.init();