// The comic version of the story (ADR to be numbered): pictures with the words drawn into them, so a language has a comic only when its pictures exist.
// Today that is Vietnamese. The text chapter stays the full equivalent: the alt of a picture says what happens on the page and points to it.
// Every string here is a draft for Voice (C4) to review; the picture files are Vinh's, used as they are.

/** The comic page of each chapter kind (the keys of PATHS) */
export const COMIC_KIND = { story: "comic", story2: "comic2", story3: "comic3" };

export const COMIC = {
  vi: {
    ui: {
      mode: "Cách đọc",
      text: "Đọc chữ",
      comic: "Xem truyện tranh",
      sub: "Truyện tranh, tập {n}",
      hint: "Chạm vào trang để đọc toàn màn hình, lướt trái hoặc phải để lật trang.",
      credit: "Truyện tranh này do AI vẽ, theo ý tưởng và lời của Vinh Codon. Bản chữ của chương là bản đầy đủ.",
      open: "Đọc toàn màn hình",
      reader: { label: "Đọc truyện tranh", close: "Đóng", prev: "Trang trước", next: "Trang sau", cover: "Bìa", page: "Trang {n} / {total}" },
    },
    chapters: {
      story: {
        n: 1,
        title: "Truyện tranh: Tôi là Peak",
        desc: "Chương 1 của câu chuyện đằng sau Peak, bản truyện tranh: Vinh Codon lúc 02:14 sáng, một chỗ trống vừa một con mèo, và Peak. Có bản chữ đầy đủ.",
        cover: { file: "ch1-cover.webp", alt: "Bìa Streakboom Comics, chương 1: Tôi là Peak. Vinh gõ máy tính lúc đêm khuya; trên màn hình, Peak, chú mèo vàng, ngồi trên mép một cửa sổ nhỏ." },
        pages: [
          { file: "ch1-p1.webp", h: 1805, alt: "Trang 1: lúc 02:14 sáng Vinh làm việc trước máy tính; khi đứng dậy lấy nước, anh thấy một chỗ trống nhỏ trên bàn, vừa cỡ một con mèo. Chữ đầy đủ ở bản Đọc chữ." },
          { file: "ch1-p2.webp", h: 1792, alt: "Trang 2: Peak ngồi trong màn hình, kể rằng chủ của mình thức khuya và mình bận ngồi; khi Vinh đứng dậy lấy nước, hai bên liếc nhau và không ai nói gì. Chữ đầy đủ ở bản Đọc chữ." },
          { file: "ch1-p3.webp", h: 1760, alt: "Trang 3: Vinh trò chuyện với Peak, Peak báo hết giờ làm và đòi được vuốt ve, rồi ngủ trên màn hình khi Vinh quay lại làm việc. Chữ đầy đủ ở bản Đọc chữ." },
        ],
      },
      story2: {
        n: 2,
        title: "Truyện tranh: Paws ghé chơi",
        desc: "Chương 2 của câu chuyện đằng sau Peak, bản truyện tranh: Paws, chú chó, ghé chơi và xin canh một con bug. Một câu chuyện, không phải tính năng của ứng dụng.",
        cover: { file: "ch2-cover.webp", alt: "Bìa Streakboom Comics, chương 2: Paws ghé chơi. Vinh uống nước bên máy tính; trên màn hình, Peak và Paws, chú chó, ngồi trên mép một cửa sổ nhỏ." },
        pages: [
          { file: "ch2-p1.webp", h: 1804, alt: "Trang 1: Vinh hỏi có muốn mời Paws vào nói chuyện không; Peak không nhúc nhích. Paws nhảy lên cạnh Peak và hỏi hai người đang nói chuyện gì. Chữ đầy đủ ở bản Đọc chữ." },
          { file: "ch2-p2.webp", h: 1804, alt: "Trang 2: Paws xin phép đứng canh một con bug trên màn hình và chào từng biểu tượng; Peak nhìn, rồi Vinh quay lại gõ máy. Chữ đầy đủ ở bản Đọc chữ." },
        ],
      },
      story3: {
        n: 3,
        title: "Truyện tranh: Peak, xê ra",
        desc: "Chương 3 của câu chuyện đằng sau Peak, bản truyện tranh: một cửa sổ nhỏ, một ô điền tên và một con mèo đang ngồi chắn đường. Có bản chữ đầy đủ.",
        cover: { file: "ch3-cover.webp", alt: "Bìa Streakboom Comics, chương 3: Peak, xê ra. Vinh chỉ vào một cửa sổ nhỏ trên màn hình, nơi Peak ngồi với vẻ mặt cau có." },
        pages: [
          { file: "ch3-p1.webp", h: 1934, alt: "Trang 1: Vinh mở một cửa sổ nhỏ để điền tên tài khoản, Peak nhảy sang mép cửa sổ; Vinh kéo rộng cửa sổ và bảo Peak xê ra. Chữ đầy đủ ở bản Đọc chữ." },
          { file: "ch3-p2.webp", h: 1921, alt: "Trang 2: Peak nhích sang một bước cho có lệ, Vinh kéo cửa sổ rộng thêm, gõ tên tài khoản rồi thu cửa sổ hẹp lại, và Peak về chỗ cũ. Chữ đầy đủ ở bản Đọc chữ." },
        ],
      },
    },
  },
};

/** The URL of a picture of a language's comic */
export const comicImage = (lang, file) => `/assets/comic/${lang}/${file}`;
/** Whether a language has the comic of a chapter kind */
export const hasComic = (lang, kind) => Boolean(COMIC[lang] && COMIC[lang].chapters[kind]);
