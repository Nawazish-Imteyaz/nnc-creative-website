# NNC.CREATIVE: setup aur use guide

Sab kuch aapke apne Cloudflare account mein chalta hai: website, admin panel, database, images aur videos.

## Cost
Free plan use hota hai. Free limit cross hone par service us din ke liye ruk sakti hai, lekin automatic charge nahi hota. Paid plan khud se enable mat karna.

- Ek file: maximum 50 MB
- Total images + videos: lagbhag 950 MB

## 1. Website publish karna (developer)
```
npm install
npx wrangler login
npm run deploy
npx wrangler secret put SETUP_CODE
```
`SETUP_CODE` kam se kam 16 characters ka secret code hai. Ise safe rakho: isi se admin login banta aur reset hota hai.

## 2. Admin login banana (sirf pehli baar)
1. https://nnc-creative.nnc-creative.workers.dev/admin kholo.
2. Setup code, email aur naya password (12+ characters) daalo.
3. **Save and sign in** dabao.

Password bhool gaye? Login page par **Forgot your password?** dabao aur setup code se naya password banao.

## 3. Naya project upload karna (mobile ya computer)
1. **Choose File** se image ya video select karo.
2. Title, category aur description bharo.
3. **Preview** se check karo.
4. **Publish** dabao. Project turant website par aa jayega. Abhi nahi dikhana ho to **Save as draft** dabao.

Upload ke time page open rakho. Video ke liye MP4 (H.264) sabse safe hai.

## 4. Manage karna
**All projects** mein: Preview, Edit, Publish/Unpublish, Feature aur Delete. **Contact buttons** mein WhatsApp number aur email set karo. **Enquiries** mein clients ke messages milenge.

## 5. Backup
Har mahine, aur bade changes se pehle, computer par **Download backup** dabao. ZIP mein saari images, videos aur `content.json` (text, categories, enquiries) hoti hai. Isme clients ki contact details hain, isliye ZIP private rakho.

Code ka backup GitHub par hai. Database ko Cloudflare se pichhle 7 din ke kisi bhi time par restore kiya ja sakta hai.

## 6. Ownership
Code: GitHub account. Website, database aur files: Cloudflare account. Dono accounts ka password aur 2-step verification owner ke paas hona chahiye.
