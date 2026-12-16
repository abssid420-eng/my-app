# Run in Google Cloud Shell:  python3 tools/ssl_keys.py
# Asks for the SSLCommerz store id and password, checks them with SSLCommerz, and saves them
# where functions/pay.js reads them. Nothing is written to a file or printed.
import getpass, json, subprocess, time, urllib.parse, urllib.request

PROJECT = 'orbit-academy-4f898'
DOCS = f'https://firestore.googleapis.com/v1/projects/{PROJECT}/databases/(default)/documents'
RETURN = f'https://asia-south1-{PROJECT}.cloudfunctions.net/payReturn'

store_id = input('Store ID: ').strip()
store_pass = getpass.getpass('Store Password (screen e kichu dekha jabe na): ').strip()
sandbox = input('Test (sandbox) store? y/N: ').strip().lower() == 'y'
if not store_id or not store_pass:
    raise SystemExit('ID ar Password duitai din.')

host = 'https://sandbox.sslcommerz.com' if sandbox else 'https://securepay.sslcommerz.com'
body = dict(store_id=store_id, store_passwd=store_pass, total_amount='10', currency='BDT',
            tran_id='CHECK%d' % int(time.time()), success_url=RETURN, fail_url=RETURN, cancel_url=RETURN,
            ipn_url=RETURN, cus_name='Check', cus_email='student@orbitacademyonline.com',
            cus_phone='01940397703', cus_add1='Bangladesh', cus_city='Dhaka', cus_country='Bangladesh',
            shipping_method='NO', product_name='Wallet recharge', product_category='Education',
            product_profile='non-physical-goods')
with urllib.request.urlopen(host + '/gwprocess/v4/api.php', urllib.parse.urlencode(body).encode()) as r:
    out = json.load(r)
if out.get('status') != 'SUCCESS':
    raise SystemExit('SSLCommerz mane ni: ' + str(out.get('failedreason') or 'ID ba Password milche na'))

token = subprocess.check_output(['gcloud', 'auth', 'print-access-token'], text=True).strip()


def save(path, fields):
    values = {k: ({'booleanValue': v} if isinstance(v, bool) else {'stringValue': v}) for k, v in fields.items()}
    mask = '&'.join('updateMask.fieldPaths=' + k for k in fields)
    req = urllib.request.Request(f'{DOCS}/{path}?{mask}', json.dumps({'fields': values}).encode(), method='PATCH',
                                 headers={'Authorization': 'Bearer ' + token, 'Content-Type': 'application/json'})
    urllib.request.urlopen(req).close()


save('serverSecrets/sslcommerz', {'storeId': store_id, 'storePass': store_pass})
save('config/app', {'sslOn': True, 'sslSandbox': sandbox})
print('\nHoye gese: SSLCommerz jukto, online recharge chalu.')
