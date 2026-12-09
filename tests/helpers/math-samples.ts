export interface MathSample {
  label: string
  latex: string
}

/**
 * Formula matrix covering the LaTeX teachers use across math, physics and
 * statistics. Every sample must render on screen (KaTeX) and convert to Office
 * Math (Temml/KaTeX + mathml2omml).
 */
export const MATH_SAMPLES: MathSample[] = [
  // 基本運算、上下標、括號
  { label: '四則運算', latex: String.raw`a+b-c\times d\div e=\frac{1}{2}` },
  { label: '上下標', latex: String.raw`x_{1}^{2}+y_{n+1}^{k-1}` },
  { label: '各式括號', latex: String.raw`\left(\frac{a}{b}\right)\left[x\right]\left\{y\right\}` },
  // 分數、根號、指數、對數
  { label: '分數與根號', latex: String.raw`\frac{a+b}{\sqrt{x}}+\sqrt[3]{y}` },
  { label: '指數與對數', latex: String.raw`e^{i\pi}+1=0,\quad \log_2 8=3,\quad \ln e=1` },
  // 希臘字母、特殊符號
  { label: '希臘字母', latex: String.raw`\alpha\beta\gamma\delta\epsilon\lambda\mu\pi\sigma\omega\Omega\Delta` },
  { label: '特殊符號', latex: String.raw`\infty\partial\nabla\hbar\ell\dots\cdots\circ` },
  // 三角函數、反三角函數
  { label: '三角函數', latex: String.raw`\sin^2 x+\cos^2 x=1,\quad \tan\theta=\frac{\sin\theta}{\cos\theta}` },
  { label: '反三角函數', latex: String.raw`\arcsin x+\arctan x+\arccos x` },
  // 極限、微分、積分、多重積分
  { label: '極限', latex: String.raw`\lim_{x\to 0}\frac{\sin x}{x}=1` },
  { label: '微分', latex: String.raw`\frac{d}{dx}f(x)=f'(x),\quad \frac{\partial^2 u}{\partial x^2}` },
  { label: '積分與線積分', latex: String.raw`\int_{0}^{1}x^2\,dx=\frac{1}{3},\quad \oint_C \vec{F}\cdot d\vec{r}` },
  { label: '多重積分', latex: String.raw`\iint_D f(x,y)\,dA+\iiint_V g\,dV` },
  // 求和、連乘、大型運算子
  { label: '求和與連乘', latex: String.raw`\sum_{n=1}^{\infty}\frac{1}{n^2}=\frac{\pi^2}{6},\quad \prod_{k=1}^{n}k=n!` },
  { label: '聯集與交集', latex: String.raw`\bigcup_{i=1}^{n}A_i,\quad \bigcap_{i=1}^{n}B_i` },
  // 矩陣、行列式、向量
  { label: '矩陣', latex: String.raw`\begin{pmatrix}1&2\\3&4\end{pmatrix}\begin{bmatrix}a\\b\end{bmatrix}` },
  { label: '行列式', latex: String.raw`\det\begin{vmatrix}a&b\\c&d\end{vmatrix}=ad-bc` },
  { label: '向量', latex: String.raw`\vec{a}\cdot\vec{b}=\|\vec{a}\|\|\vec{b}\|\cos\theta` },
  // 分段函數、聯立方程式、對齊公式
  { label: '分段函數', latex: String.raw`f(x)=\begin{cases}x^2 & x\ge 0\\ -x & x<0\end{cases}` },
  { label: '聯立方程式', latex: String.raw`\begin{cases}2x+y=5\\ x-y=1\end{cases}` },
  { label: '對齊公式', latex: String.raw`\begin{aligned}a^2+b^2&=c^2\\ (a+b)^2&=a^2+2ab+b^2\end{aligned}` },
  // 不等式、集合、邏輯
  { label: '不等式', latex: String.raw`-1\le x<2,\quad y\ne 0,\quad z\ge 3` },
  { label: '集合', latex: String.raw`A\cup B\subseteq C,\quad x\in\mathbb{R}\setminus\{0\},\quad \emptyset` },
  { label: '邏輯', latex: String.raw`\forall x\,\exists y: P(x)\land Q(y)\implies R(x,y)` },
  { label: '邏輯等價', latex: String.raw`P\iff Q,\quad \neg(P\lor Q)` },
  // 機率、統計、排列組合
  { label: '機率', latex: String.raw`\operatorname{Pr}(A\mid B)=\frac{P(A\cap B)}{P(B)}` },
  { label: '統計', latex: String.raw`\bar{x}=\frac{1}{n}\sum_{i=1}^{n}x_i,\quad \sigma^2=\frac{\sum (x_i-\mu)^2}{n}` },
  { label: '排列組合', latex: String.raw`\binom{n}{k}=\frac{n!}{k!(n-k)!}` },
  // 字體、粗體、裝飾
  { label: '數學字體', latex: String.raw`\mathbb{R}\,\mathcal{L}\,\mathfrak{g}\,\mathsf{T}\,\mathtt{code}` },
  { label: '粗體與裝飾', latex: String.raw`\mathbf{v}\,\boldsymbol{\alpha}\,\hat{x}\,\tilde{y}\,\overline{AB}\,\underline{z}` },
  // MathLive 專用指令
  { label: 'MathLive 常數', latex: String.raw`\exponentialE^{\imaginaryI\pi}+1=0` },
  { label: 'MathLive 微分', latex: String.raw`\frac{\differentialD y}{\differentialD x}` },
  { label: 'MathLive 空白欄位', latex: String.raw`\placeholder{x}+\placeholder{}` },
  { label: '截圖中的公式', latex: String.raw`9999\exponentialE\pi` },
]
