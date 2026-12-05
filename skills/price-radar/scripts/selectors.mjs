// selectors.mjs —— 所有页面选择器集中在这里，页面改版只改这一处。
// 京东类名带 hash 后缀（如 _product-item_88ueb_1），用 [class*="..."] 匹配更抗改版；
// 淘宝天猫的 CSS-module 前缀（doubleCardWrapper--、cartItemInfoContainer--）同理。

export const JD = {
  // 搜索页
  searchCard: '[class*="goodsCardWrapper"]',
  // 详情页
  price: '.product-price--main',
  priceList: '.product-price--gray-line-through',
  title: '.sku-title-text',
  specItem: '.specification-item-sku:not([class*="--unavailable"])',
  specAny: '[class*="specification-item"]',
  specGroup: '[class*="specification"]',
  addToCart: '#add-to-cart',
  // 评价区
  commentRoot: '.comment-root',
  allCommentsBtn: '.all-btn',
  commentTabs: ['好评', '中评', '差评'],
  // 购物车
  cartUrl: 'https://cart.jd.com/cart_index',
  cartRow: '[class*="product-item_"]',
  cartCheckbox: 'input[name="checkItem"]',
  cartQtyInput: 'input', // 京东不一定写 type 属性，用 i.type === 'text' 过滤
  cartDeleteText: '删除',
  cartDialog: '[class*="dialog_"]',
  cartDialogButton: 'a[class*="dialogButton"]',
  cartDialogMask: '[class*="dialogMask"]',
  cartCountRe: /购物车\((\d+)\)/,
};

export const TB = {
  // 搜索
  searchUrl: 'https://s.taobao.com/',
  searchBox: 'input[name="q"]',
  searchCard: 'a[class*="doubleCardWrapper"]',
  // 搜索卡片里的价格/店铺（evaluate 内使用，登记在此便于对照）
  cardPriceInt: '[class*="priceInt--"]',
  cardPriceFloat: '[class*="priceFloat--"]',
  cardShopName: '[class*="shopNameText--"]',
  // 详情
  addToCart: 'button:has-text("加入购物车")',
  skuItem: '[class*="skuValueWrap"] [class*="skuItem"]',
  priceEls: '[class*="price"], [class*="Price"]',
  priceInt: '[class*="priceInt"]',
  // 评价（文本切片）
  commentSegStart: '用户评价',
  commentSegEnd: '查看全部评价',
  showAllReviews: '[class*="ShowButton"]',
  commentItem: '[class*="Comment--"]', // 展开弹层里每条评论的容器
  // 购物车
  cartUrl: 'https://cart.taobao.com/cart.htm',
  cartRow: '[class*="cartItemInfoContainer"]',
  cartCheckbox: 'input[type="checkbox"]',
  cartQtyInput: 'input.ant-input',
  cartRowDelete: '[class*="cartOperationItem"]',
  cartModal: '.ant-modal',
  cartCountRe: /全部商品\s*[（(]?\s*(\d+)/,
};

export const MMB = {
  historyUrl: 'https://tool.manmanbuy.com/HistoryLowest.aspx',
  keyInput: '#historykey',
  searchBtn: '#searchHistory',
};

// 风控特征
export const BLOCK = {
  jdRiskUrl: /cfe\.m\.jd\.com|risk_handler/,
  tbText: /访问异常|系统检测到当前访问存在异常/,
  jdText: /请完成验证|安全验证|滑块/,
};
