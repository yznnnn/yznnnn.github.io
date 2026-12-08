/**
 * Custom JavaScript for FixIt blog site.
 * @author @Lruihao https://lruihao.cn
 */
class FixItBlog {
  /**
   * say hello
   * you can define your own functions below
   * @returns {FixItBlog}
   */
  hello() {
    console.log('custom.js: Hello FixIt!');
    return this;
  }

  /**
   * 顶栏文章标题：文章页标题滚出视口后，在顶栏左侧（logo 旁）淡入当前文章标题，
   * 点击回到文章顶部；标题右侧跟随淡入所属合集徽章（合集名，点击跳合集页），
   * 合集名取自元信息行的 .post-included-in .post-collection（多篇合集取第一个）。
   * 桌面 sticky 顶栏常驻显示；移动端 auto 顶栏上滑时显示（合集徽章仅 md+ 显示）。   * @returns {FixItBlog}
   */
  headerPageTitle() {
    const $title = document.querySelector('article.page.single .single-title');
    if (!$title) return this;
    const $collection = document.querySelector('.post-included-in .post-collection');

    const toggleClass = 'is-active';
    const $mounted = [];
    document.querySelectorAll('.header-title').forEach(($container) => {
      if ($container.querySelector('.header-page-title')) return; // 防重复挂载
      const $link = document.createElement('a');
      $link.className = 'header-page-title';
      $link.href = '#';
      $link.textContent = $title.textContent.trim();
      $link.title = $link.textContent;
      $link.addEventListener('click', (e) => {
        e.preventDefault();
        window.scrollTo({ top: 0, behavior: 'smooth' });
      });
      $container.appendChild($link);
      $mounted.push($link);

      if ($collection) {
        // 合集徽章（合集名，链接与元信息行合集一致）
        const $badge = document.createElement('a');
        $badge.className = 'header-page-collection';
        $badge.href = $collection.getAttribute('href');
        $badge.title = $collection.textContent.trim();
        $badge.textContent = $collection.textContent.trim();
        $container.appendChild($badge);
        $mounted.push($badge);
      }
    });
    if (!$mounted.length) return this;

    // 标题仍在视口内 → 隐藏；滚出视口 → 显示
    new IntersectionObserver(([entry]) => {
      $mounted.forEach(($el) => $el.classList.toggle(toggleClass, !entry.isIntersecting));
    }).observe($title);
    return this;
  }

  /**
   * initialize
   * @returns {FixItBlog}
   */
  init() {
    this.hello();
    this.headerPageTitle();
    return this;
  }
}

/**
 * immediate execution
 */
(() => {
  window.fixitBlog = new FixItBlog();
  // it will be executed when the DOM tree is built
  document.addEventListener('DOMContentLoaded', () => {
    window.fixitBlog.init();
  });
})();
