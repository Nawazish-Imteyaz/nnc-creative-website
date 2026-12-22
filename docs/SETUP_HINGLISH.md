# NNC.CREATIVE — Website & Admin Setup (Hinglish)

Ye project ek responsive portfolio website + Supabase-powered admin dashboard hai. Frontend static HTML/CSS/JavaScript hai; isliye hosting par Node server ki zaroorat nahi hai.

## Project mein kya hai?

- `public/index.html` — public website (Home, About, Services, Portfolio, Approach/Case Studies, Contact)
- `public/styles.css` — premium dark theme, mobile/tablet/desktop responsive layout
- `public/app.js` — public portfolio, category filters, project detail popup
- `public/admin.html` — private admin login + dashboard
- `public/admin.css` / `public/admin.js` — project, upload aur category management
- `public/config.js` — Supabase + Instagram + optional WhatsApp/email settings
- `supabase/schema.sql` — tables, admin allow-list, RLS security policies aur public media bucket
- `public/assets/nnc-logo.jpg` — tumhare Instagram screenshot se crop kiya gaya NNC logo

## Free services ka plan

| Service | Kaam | Free use |
|---|---|---|
| GitHub | Source code repository | Free account |
| Cloudflare Pages | Website hosting / live URL | Free static-site hosting |
| Supabase | Database, login, image/video storage | Free tier quotas ke andar |

**Important:** Free plans ki storage, bandwidth, file-size aur usage limits hoti hain; providers in limits ko badal sakte hain. Supabase bucket mein har file ke liye 50 MB app-level limit rakhi hai. Videos compress karke upload karna behtar rahega. Free plan ko 0 investment mein use kar sakte ho, lekin quota cross hone par service pause/limit ho sakti hai ya paid upgrade ka option aa sakta hai. Kisi paid upgrade ko enable mat karna jab tak tum khud approve na karo.

---

## Step 1 — Supabase project banao

1. `https://supabase.com` open karo aur free account banao.
2. New project create karo. Strong database password set karo aur ise safe jagah note karo.
3. Project ready hone ke baad left menu se **SQL Editor** open karo.
4. **New query** par click karo.
5. Is folder ki `supabase/schema.sql` file ka poora code copy karke SQL Editor mein paste karo.
6. **Run** click karo. Query successful hone ke baad Tables mein `categories`, `projects`, `admin_users` aur Storage mein `portfolio` bucket create honi chahiye.

## Step 2 — Admin login banao (secure method)

1. Supabase Dashboard → **Authentication** → **Users** → **Add user**.
2. Apna email aur ek strong password daal kar user create karo. Ye hi tumhara website admin login hoga.
3. User list mein us user ka **UUID / ID** copy karo.
4. SQL Editor mein ye query chalao; UUID ko apne copied UUID se replace karo:

```sql
insert into public.admin_users (user_id)
values ('PASTE-YOUR-USER-UUID-HERE'::uuid)
on conflict do nothing;
```

5. Ab sirf allow-listed user admin panel access kar sakta hai. Website ke login page par sign-up option nahi hai.
6. Security ke liye Supabase Authentication settings mein public sign-ups disable kar do (agar tumhe additional users ki zaroorat nahi hai).

**Admin access:** Live website ke baad `https://YOUR-SITE.pages.dev/admin.html` open karo. Wahi Supabase email/password se sign in karo.

## Step 3 — Website ko Supabase se connect karo

1. Supabase Dashboard → **Project Settings** → **API** (ya **Data API / API Keys**, dashboard version ke hisaab se).
2. **Project URL** copy karo.
3. **anon / publishable public key** copy karo. `service_role` ya secret key kabhi copy mat karna.
4. Website project ki `public/config.js` file kholo aur values replace karo:

```js
window.NNC_CONFIG = {
  SUPABASE_URL: "https://YOUR-PROJECT.supabase.co",
  SUPABASE_ANON_KEY: "YOUR_PUBLIC_ANON_OR_PUBLISHABLE_KEY",
  INSTAGRAM_URL: "https://www.instagram.com/nnc.creative/",
  WHATSAPP_NUMBER: "",
  CONTACT_EMAIL: ""
};
```

5. WhatsApp number international format mein, sirf digits ke saath daalna (example: `919876543210`). Email bhi fill kar sakte ho. Blank chhodoge to ye optional buttons website par show nahi honge.

Public anon/publishable key browser mein use hoti hai; database ko protect karne ka kaam RLS policies karti hain. **Service-role key browser/client code mein kabhi mat daalna.**

## Step 4 — GitHub par upload karo

1. `https://github.com` par free account banao / sign in karo.
2. New repository banao, example name: `nnc-creative-website`.
3. Is ZIP ko extract karo. Folder ke andar ka sab kuch (`public`, `supabase`, `docs`, `CLAUDE.md`) repository ke root mein upload karo. Dhyan rahe `index.html` `public` folder ke andar ho.
4. `config.js` mein Supabase values set karne ke baad changes commit/push karo.
5. Repository ko private rakho; Cloudflare Pages private repo ke saath bhi kaam karta hai. `config.js` mein sirf public anon key hogi; kabhi service-role key, DB password ya admin password upload mat karna.

## Step 5 — Cloudflare Pages par free website live karo

1. `https://dash.cloudflare.com` par free account banao / sign in karo.
2. Left menu se **Workers & Pages** kholo → **Create application** → **Pages** → **Connect to Git** / **Import an existing Git repository**.
3. GitHub connect karke `nnc-creative-website` repository select karo. Private GitHub repository bhi connect kar sakte ho.
4. Framework preset **None** select karo.
5. Build command `exit 0` rakho (ye plain static HTML site hai). Build output directory `public` rakho (`.` nahi, warna internal docs bhi public ho jayenge), aur root directory default chhodo.
6. **Save and Deploy** click karo.
7. Cloudflare Pages tumhe live URL dega, example `https://nnc-creative-website.pages.dev`.
8. Public website check karo. Admin panel ka URL `/admin.html` hoga.

GitHub par baad mein code push karoge to Cloudflare Pages automatically redeploy karega. Cloudflare Direct Upload se sirf `public` folder bhi deploy kar sakte ho, lekin Git integration se automatic updates aasaan rahenge.

## Admin panel ka use kaise karna hai?

1. `YOUR-LIVE-URL/admin.html` kholo.
2. Supabase admin email/password se sign in karo.
3. **Add a project** form mein title, category, client/brand, description aur project details bharo.
4. Project image/video choose karo. New project ke liye media file required hai.
5. **Featured project** tick karne se featured project priority mein show hoga.
6. **Publish on website** checked rakho, phir Save Project karo. Unchecked hone par woh public portfolio mein nahi dikhega.
7. Neeche **All projects** se Edit, Publish/Unpublish aur Delete kar sakte ho.
8. Categories section se category add/delete karo. Category delete karne par existing projects delete nahi honge; woh uncategorised ho jayenge.

## Live karne se pehle checklist

- [ ] `config.js` mein correct Supabase Project URL + public anon/publishable key
- [ ] `schema.sql` successfully run
- [ ] Supabase Auth user created
- [ ] Auth user UUID `admin_users` table mein added
- [ ] Cloudflare Pages live URL open hota hai
- [ ] `/admin.html` login works
- [ ] Admin se test image project upload, publish, edit, unpublish aur delete karke dekha
- [ ] Instagram link correct hai
- [ ] WhatsApp/email (agar dena ho) `config.js` mein set kiya

## Security aur limitations

- RLS policies ke bina website ko live mat karo. Supabase SQL file policies enable karti hai.
- `SUPABASE_ANON_KEY` public/browser key hai; `service_role` key secret hoti hai. Secret key ko `config.js` mein kabhi mat rakho.
- Admin allow-list mein manually add kiye bina account dashboard use nahi kar sakta.
- Portfolio files `portfolio` public bucket mein hain, isliye published/unpublished status database record ko hide karta hai; agar kisi ko direct media URL mil jaye to media file public URL par accessible ho sakti hai. Private client assets upload mat karo.
- Current project code free external services use karta hai; hosting account tumhare GitHub/Cloudflare/Supabase accounts par hoga. Main apne server par permanent hosting provide nahi kar raha.
- Ye initial release hai. Live publish se pehle tumhare own accounts par end-to-end test zaroor karna.

## Troubleshooting

**Login: Invalid login credentials** — Supabase Auth Users mein user/email/password check karo.

**This account is not on the admin allow-list** — Correct Auth user UUID ko `public.admin_users` table mein insert karo.

**Portfolio could not be loaded** — `config.js` URL/key check karo aur confirm karo `schema.sql` successfully run hua hai.

**Upload not allowed / row-level security error** — Check karo signed-in user `admin_users` mein hai aur Storage policies create hui hain.

**Video upload fail** — File 50 MB se chhoti karo; MP4 (H.264) video browser compatibility ke liye safest choice hai.
