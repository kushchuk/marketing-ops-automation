# 2. Mapping every automated email, then fixing what you can yourself

## The situation

Every website and webstore form ended up as a CRM lead through one mailbox. Beyond that, nobody had the full picture:
- Sales saw webstore mail in a shared inbox without knowing why;
- some order emails still went to people who had left;
- replies went to a domain the company didn't own.

## The method

1. **Ask precise questions.** Ten numbered questions went to the agency in one message.
2. **Turn the answer into a map:** one row per automated email. See [`templates/email-flow-map.csv`](../templates/email-flow-map.csv). The real map had **22 flows**.

   | Column | Meaning |
   |---|---|
   | flow | What triggers it ("order placed", "quote form") |
   | system | Which platform sends it |
   | to · from · reply_to | Who gets it, who it's from, where replies go |
   | subject | The subject line |
   | owner | Who should act on it |
   | change_in | **admin** (changeable in-house) or **code** (needs the developers) |
   | status | ok · change proposed · changed · waiting for sign-off |

3. **Split admin from code.** Make the admin changes yourself first. **7 settings were changed in admin, with no development ticket.**
4. **Get business sign-off before paying for code changes.** A short review document showed Sales "now vs proposed" for each flow, with subject-line options. The agency estimated the code changes at several days; they wait for Sales' decision.

## Why it works

- **The map makes ownership visible:** every email has someone who acts on it.
- **Admin first** means the cheap fixes happen the same day.
- **Sign-off first** means paid development goes only to changes the business actually wants.
