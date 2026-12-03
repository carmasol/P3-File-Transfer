import {
    clientContentType,
    forbiddenExtensionsMessage,
    isForbiddenFileName,
    restoreOriginalName,
} from './upload-rules';

describe('isForbiddenFileName', () => {
    it('refuse les extensions exécutables, quelle que soit la casse', () => {
        expect(isForbiddenFileName('setup.EXE')).toBe(true);
        expect(isForbiddenFileName('script.Ps1')).toBe(true);
        expect(isForbiddenFileName('archive.jar')).toBe(true);
    });

    it('refuse aussi avec des points ou des espaces finaux', () => {
        expect(isForbiddenFileName('virus.exe.')).toBe(true);
        expect(isForbiddenFileName('virus.exe ')).toBe(true);
    });

    it('laisse passer les fichiers ordinaires', () => {
        expect(isForbiddenFileName('rapport.pdf')).toBe(false);
        expect(isForbiddenFileName('photo.png')).toBe(false);
        expect(isForbiddenFileName('archive.zip')).toBe(false);
        expect(isForbiddenFileName(undefined)).toBe(false);
    });

    it('cite les extensions refusées dans le message', () => {
        expect(forbiddenExtensionsMessage()).toContain('.exe');
        expect(forbiddenExtensionsMessage()).toContain('.jar');
    });
});

describe('restoreOriginalName', () => {
    it('conserve un nom simple', () => {
        expect(restoreOriginalName('rapport.pdf')).toBe('rapport.pdf');
    });

    it('retire le chemin fourni par le client', () => {
        expect(restoreOriginalName('C:\\Users\\moi\\rapport.pdf')).toBe(
            'rapport.pdf',
        );
        expect(restoreOriginalName('../../etc/passwd')).toBe('passwd');
    });

    it('rétablit l’UTF-8 qu’un nom décodé en latin1 a cassé', () => {
        // « café.txt » envoyé en UTF-8 puis lu en latin1 par multer.
        const mangled = Buffer.from('café.txt', 'utf8').toString('latin1');

        expect(restoreOriginalName(mangled)).toBe('café.txt');
    });

    it('retombe sur un nom par défaut quand le nom est vide', () => {
        expect(restoreOriginalName(undefined)).toBe('fichier');
        expect(restoreOriginalName('')).toBe('fichier');
        expect(restoreOriginalName('dossier/')).toBe('fichier');
    });

    it('tronque un nom trop long à 255 caractères', () => {
        const long = 'a'.repeat(300);

        expect(restoreOriginalName(long)).toHaveLength(255);
    });
});

describe('clientContentType', () => {
    it('normalise le type déclaré (minuscules, sans paramètres)', () => {
        expect(clientContentType('text/plain; charset=utf-8')).toBe(
            'text/plain',
        );
        expect(clientContentType('IMAGE/PNG')).toBe('image/png');
        expect(
            clientContentType(
                'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            ),
        ).toBe(
            'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        );
    });

    it('refuse une valeur qui n’est pas un type MIME', () => {
        expect(clientContentType('')).toBeUndefined();
        expect(clientContentType('javascript:alert(1)')).toBeUndefined();
        expect(clientContentType('pas-un-type')).toBeUndefined();
        expect(clientContentType('/')).toBeUndefined();
    });
});
