# GitHub Desktop par Windows project upload karne ka simple guide

> Is guide mein `Mochy-Music-Windows-Final-Feature-Port.zip` ko use karna hai. ZIP ko repository ke andar seedha mat daalna.

## 1. Apni cloned repository kholo

1. GitHub Desktop kholo aur top-left **Current repository** mein apna Mochy repository select karo.
2. **Repository → Show in Explorer** par click karo.
3. Jo folder khulega, wohi tumhara local GitHub repository folder hai. Is Explorer window ko khula rehne do.

## 2. Purane project files replace karo

1. Repository folder mein **View → Show → Hidden items** on karo, taaki `.git` folder dikh sake.
2. Repository folder ke andar sab purani project files/folders select karke delete karo.
3. **`.git` folder ko select ya delete mat karna.** Sirf project files delete karni hain.

## 3. Naya ZIP extract karke sahi jagah paste karo

1. `Mochy-Music-Windows-Final-Feature-Port.zip` par right-click karo → **Extract All**.
2. Extract hua `Mochy-Music-Windows-GitHub` folder kholo.
3. Uske andar wali **saari files aur folders** select karo (`Ctrl + A`) aur copy karo (`Ctrl + C`).
4. Step 1 mein khula repository folder wapas kholo.
5. Wahan paste karo (`Ctrl + V`).

**Sahi structure kaise dikhega?** Repository root mein `.git`, `.github`, `app`, `desktop`, `modules`, `providers`, `gradle`, `settings.gradle.kts` aur README files seedhe nazar aani chahiye. `Mochy-Music-Windows-GitHub` ke naam ka ek extra nested folder repository root ke andar nahi hona chahiye.

## 4. Commit aur Push karo

1. GitHub Desktop par wapas jao. Left side **Changes** mein files ki list aani chahiye.
2. Neeche **Summary** mein `Update Mochy Windows desktop feature port` likho.
3. **Commit to main** par click karo.
4. Upar **Push origin** par click karo.

## 5. Windows EXE build chalao

1. Browser mein apni GitHub repository kholo.
2. **Actions** tab par click karo.
3. **Build Mochy Music Windows EXE** workflow select karo.
4. **Run workflow** dabao aur `main` branch select karke confirm karo.
5. Build run successful (green tick) hone do.
6. Completed run kholo aur **Artifacts** mein `Mochy-Music-Windows-x64` download karo. Us artifact mein installer aur portable `.exe` hoga.

Agar workflow red/fail ho, completed run ka **full error log** bhejna. Sirf red cross ka screenshot nahi—failure wale step ka log chahiye.
